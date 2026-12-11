import { query, withTransaction } from "./index";
import { createHash } from "node:crypto";
import { parseVipSourceLink } from "@/lib/vip/source-link";
import { z } from "zod";
import type { PoolClient } from "pg";

const draftInput = z.object({
  title: z.string().trim().max(200),
  description: z.string().trim().max(20000),
  vipPriceAmount: z.number().finite().positive().max(9999999999.99).nullable(),
  vipPriceCurrency: z.enum(["KZT", "EUR", "USD", "RUB"]).nullable(),
  imageRightsConfirmed: z.boolean(),
}).refine(value => (value.vipPriceAmount === null) === (value.vipPriceCurrency === null))
  .refine(value => value.vipPriceAmount === null
    || Math.abs(value.vipPriceAmount * 100 - Math.round(value.vipPriceAmount * 100)) < 0.0001);

export interface VipDraftInput {
  title: string;
  description: string;
  vipPriceAmount: number | null;
  vipPriceCurrency: string | null;
  imageRightsConfirmed: boolean;
}

async function lockVipPreview(client: PoolClient, id: string): Promise<void> {
  const result = await client.query("SELECT id FROM sebo.vip_previews WHERE id = $1 FOR UPDATE", [id]);
  if (!result.rows[0]) throw new Error("Preview unavailable");
}

// All entrypoints must call requireVipAdmin before these internal DB helpers.
export async function createVipDraft(adminId: string, sourceUrl: string): Promise<string> {
  const source = parseVipSourceLink(sourceUrl);
  return withTransaction(async client => {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO sebo.vip_previews (source_url, source_platform, title, erstellt_von)
       VALUES ($1, $2, $3, $4) ON CONFLICT (source_url) DO NOTHING RETURNING id`,
      [source.url, source.platform, source.titleSuggestion.slice(0, 200), adminId],
    );
    if (inserted.rows[0]) return inserted.rows[0].id;
    // A separate statement sees the winning concurrent insert at READ COMMITTED.
    const existing = await client.query<{ id: string }>(
      "SELECT id FROM sebo.vip_previews WHERE source_url = $1", [source.url],
    );
    if (!existing.rows[0]) throw new Error("Preview unavailable");
    return existing.rows[0].id;
  });
}

export async function saveVipDraft(_adminId: string, id: string, input: VipDraftInput): Promise<void> {
  const value = draftInput.parse(input);
  await withTransaction(async client => {
    await lockVipPreview(client, id);
    // Status and customer fields change in one statement, never in separate commits.
    await client.query(
      `UPDATE sebo.vip_previews SET status = 'draft', title = $2, description = $3,
       vip_price_amount = $4, vip_price_currency = $5, image_rights_confirmed = $6,
       freigegeben_von = NULL, freigegeben_am = NULL, zurueckgezogen_am = NULL WHERE id = $1`,
      [id, value.title, value.description, value.vipPriceAmount, value.vipPriceCurrency, value.imageRightsConfirmed],
    );
  });
}

export async function publishVipPreview(adminId: string, id: string, expectedReviewToken?: string): Promise<boolean> {
  return withTransaction(async client => {
    await lockVipPreview(client, id);
    // Re-read under the same lock used by every editor/image mutation. The
    // reviewed image set and customer fields must still be exactly current.
    if (expectedReviewToken !== undefined) {
      const current = await readAdminVipPreview(id, client);
      if (current?.reviewToken !== expectedReviewToken) return false;
    }
    const result = await client.query(
      `UPDATE sebo.vip_previews p SET status = 'visible', freigegeben_von = $1,
       freigegeben_am = now(), zurueckgezogen_am = NULL
       WHERE p.id = $2 AND p.produkt_id IS NULL AND p.status = 'draft' AND length(trim(p.title)) > 0
         AND length(trim(p.description)) > 0 AND p.image_rights_confirmed = true
         AND EXISTS (SELECT 1 FROM sebo.vip_preview_images i WHERE i.preview_id = p.id)
         AND (p.sourcing_candidate_id IS NULL OR EXISTS (
           SELECT 1 FROM sebo.sourcing_candidates sc WHERE sc.id = p.sourcing_candidate_id
             AND sc.status NOT IN ('rejected', 'purchased', 'received')))
       RETURNING p.id`, [adminId, id],
    );
    return result.rows.length === 1;
  });
}

export async function withdrawVipPreview(_adminId: string, id: string): Promise<void> {
  await withTransaction(async client => {
    await lockVipPreview(client, id);
    await client.query(
      "UPDATE sebo.vip_previews SET status = 'withdrawn', zurueckgezogen_am = now() WHERE id = $1", [id],
    );
  });
}

async function demoteVipPreview(client: PoolClient, id: string): Promise<void> {
  await client.query(
    `UPDATE sebo.vip_previews SET status = 'draft', freigegeben_von = NULL, freigegeben_am = NULL
     WHERE id = $1 AND status = 'visible'`, [id],
  );
}

export async function reorderVipImages(_adminId: string, id: string, imageIds: string[]): Promise<void> {
  await withTransaction(async client => {
    await lockVipPreview(client, id);
    const images = await client.query<{ id: string }>(
      "SELECT id FROM sebo.vip_preview_images WHERE preview_id = $1", [id],
    );
    const owned = new Set(images.rows.map(image => image.id));
    if (imageIds.length !== owned.size || new Set(imageIds).size !== owned.size
        || imageIds.some(imageId => !owned.has(imageId))) throw new Error("Images changed; reload");
    await demoteVipPreview(client, id);
    for (const [order, imageId] of imageIds.entries()) {
      await client.query(
        "UPDATE sebo.vip_preview_images SET sort_order = $3 WHERE id = $1 AND preview_id = $2",
        [imageId, id, order],
      );
    }
  });
}

// Return a key only after a confirmed commit. The action may then remove the
// unreachable private bytes. On uncertain COMMIT, retain bytes for reconciliation.
export async function deleteVipPreviewImage(_adminId: string, id: string, imageId: string): Promise<string> {
  return withTransaction(async client => {
    await lockVipPreview(client, id);
    const image = await client.query<{ object_key: string }>(
      "SELECT object_key FROM sebo.vip_preview_images WHERE id = $1 AND preview_id = $2", [imageId, id],
    );
    if (!image.rows[0]) throw new Error("Image unavailable");
    await demoteVipPreview(client, id);
    await client.query("DELETE FROM sebo.vip_preview_images WHERE id = $1 AND preview_id = $2", [imageId, id]);
    return image.rows[0].object_key;
  });
}

export interface VipAdminPreview extends VipDraftInput {
  id: string;
  reviewToken: string;
  sourceUrl: string;
  status: "draft" | "visible" | "withdrawn";
  imageIds: string[];
}

export async function listAdminVipPreviews(): Promise<{ id: string; title: string; status: VipAdminPreview["status"]; interest_count: number; open_tasks: number }[]> {
  return (await query<{ id: string; title: string; status: VipAdminPreview["status"]; interest_count: number; open_tasks: number }>(
    `SELECT p.id, p.title, p.status,
      (SELECT COUNT(*)::int FROM sebo.vip_interests i WHERE i.preview_id = p.id AND i.withdrawn_at IS NULL) AS interest_count,
      (SELECT COUNT(*)::int FROM sebo.tasks t JOIN sebo.vip_interests i ON i.id = t.vip_interest_id
       WHERE i.preview_id = p.id AND i.withdrawn_at IS NULL AND t.status IN ('offen','in_arbeit')) AS open_tasks
     FROM sebo.vip_previews p ORDER BY open_tasks DESC, p.aktualisiert_am DESC LIMIT 200`,
  )).rows;
}

export async function getAdminVipPreview(id: string): Promise<VipAdminPreview | null> {
  return readAdminVipPreview(id, { query });
}

export interface VipChannelPost {
  title: string;
  description: string;
  vipPriceAmount: number | null;
  vipPriceCurrency: string | null;
  imageKeys: string[];
}

/** Load only customer-facing fields and private image keys for a reviewed, visible card. */
export async function getVipChannelPost(id: string): Promise<VipChannelPost | null> {
  const result = await query<{
    title: string; description: string; vip_price_amount: string | null;
    vip_price_currency: string | null; image_keys: string[];
  }>(
    `SELECT p.title, p.description, p.vip_price_amount, p.vip_price_currency,
       ARRAY(SELECT i.object_key FROM sebo.vip_preview_images i
         WHERE i.preview_id = p.id ORDER BY i.sort_order, i.created_at) AS image_keys
     FROM sebo.vip_previews p
     LEFT JOIN sebo.sourcing_candidates sc ON sc.id = p.sourcing_candidate_id
     WHERE p.id = $1 AND p.status = 'visible' AND p.image_rights_confirmed = true
       AND (sc.id IS NULL OR sc.status NOT IN ('rejected', 'purchased', 'received'))`,
    [id],
  );
  const row = result.rows[0];
  if (!row || row.image_keys.length === 0) return null;
  return {
    title: row.title,
    description: row.description,
    vipPriceAmount: row.vip_price_amount === null ? null : Number(row.vip_price_amount),
    vipPriceCurrency: row.vip_price_currency,
    imageKeys: row.image_keys,
  };
}

async function readAdminVipPreview(id: string, client: { query: typeof query }): Promise<VipAdminPreview | null> {
  const result = await client.query<{
    id: string; source_url: string; status: VipAdminPreview["status"]; title: string; description: string;
    vip_price_amount: string | null; vip_price_currency: string | null;
    image_rights_confirmed: boolean; image_ids: string[];
  }>(
    `SELECT p.id, p.source_url, p.status, p.title, p.description, p.vip_price_amount,
      p.vip_price_currency, p.image_rights_confirmed,
      ARRAY(SELECT i.id FROM sebo.vip_preview_images i WHERE i.preview_id = p.id ORDER BY i.sort_order, i.created_at) AS image_ids
     FROM sebo.vip_previews p WHERE p.id = $1`, [id],
  );
  const row = result.rows[0];
  return row ? { id: row.id,
    reviewToken: createHash("sha256").update(JSON.stringify([
      row.id, row.status, row.title, row.description, row.vip_price_amount,
      row.vip_price_currency, row.image_rights_confirmed, row.image_ids,
    ])).digest("hex"),
    sourceUrl: row.source_url, status: row.status,
    title: row.title, description: row.description,
    vipPriceAmount: row.vip_price_amount === null ? null : Number(row.vip_price_amount),
    vipPriceCurrency: row.vip_price_currency, imageRightsConfirmed: row.image_rights_confirmed,
    imageIds: row.image_ids } : null;
}

export async function listVipInterests(id: string): Promise<{ customerId: string; customerName: string; interestedAt: string }[]> {
  const result = await query<{ customer_id: string; customer_name: string; interested_at: Date }>(
    `SELECT c.id AS customer_id,
       COALESCE(NULLIF(trim(concat_ws(' ', c.vorname, c.nachname)), ''), 'Клиент') AS customer_name,
       i.interested_at
     FROM sebo.vip_interests i JOIN sebo.customers c ON c.id = i.customer_id
     WHERE i.preview_id = $1 AND i.withdrawn_at IS NULL ORDER BY i.interested_at DESC`, [id],
  );
  return result.rows.map(row => ({
    customerId: row.customer_id, customerName: row.customer_name, interestedAt: row.interested_at.toISOString(),
  }));
}

export class VipImageConflict extends Error {}

// A rejected COMMIT may still have committed. Acquire the original preview lock
// before checking references, so an in-flight commit must settle first. If this
// probe fails, the caller must retain the object rather than guess at rollback.
export async function isVipImageUnreferenced(previewId: string, key: string): Promise<boolean> {
  return withTransaction(async (client) => {
    await client.query("SELECT id FROM sebo.vip_previews WHERE id = $1 FOR UPDATE", [previewId]);
    const references = await client.query<{ id: string }>(
      "SELECT id FROM sebo.vip_preview_images WHERE object_key = $1 LIMIT 1", [key],
    );
    return references.rows.length === 0;
  });
}

// Caller must authenticate first. Hold the preview lock across upload and insert:
// concurrent uploads and editorial mutations must serialize on this same row.
export async function addVipPreviewImage(
  previewId: string,
  store: () => Promise<{ key: string; contentType: string; size: number }>,
): Promise<string> {
  return withTransaction(async (client) => {
    const preview = await client.query<{ id: string }>(
      "SELECT id FROM sebo.vip_previews WHERE id = $1 FOR UPDATE", [previewId],
    );
    if (!preview.rows[0]) throw new VipImageConflict("Preview unavailable");
    const images = await client.query<{ count: number; next_order: number }>(
      `SELECT count(*)::integer AS count, COALESCE(max(sort_order) + 1, 0)::integer AS next_order
       FROM sebo.vip_preview_images WHERE preview_id = $1`, [previewId],
    );
    if (images.rows[0].count >= 10) throw new VipImageConflict("Image limit reached");
    const image = await store();
    await client.query(
      `UPDATE sebo.vip_previews SET status = 'draft', freigegeben_von = NULL, freigegeben_am = NULL
       WHERE id = $1 AND status = 'visible'`, [previewId],
    );
    const result = await client.query<{ id: string }>(
      `INSERT INTO sebo.vip_preview_images (preview_id, object_key, sort_order, mime_type, byte_size)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [previewId, image.key, images.rows[0].next_order, image.contentType, image.size],
    );
    return result.rows[0].id;
  });
}

// No public/source fields are loaded. Route verifies the current actor first.
export async function getVipImageKey(imageId: string, isAdmin: boolean): Promise<string | null> {
  const result = await query<{ object_key: string; status: string; sourcing_status: string | null }>(
    `SELECT i.object_key, p.status, sc.status AS sourcing_status
     FROM sebo.vip_preview_images i JOIN sebo.vip_previews p ON p.id = i.preview_id
     LEFT JOIN sebo.sourcing_candidates sc ON sc.id = p.sourcing_candidate_id
     WHERE i.id = $1`, [imageId],
  );
  const image = result.rows[0];
  if (!image) return null;
  if (!isAdmin && (image.status !== "visible"
      || ["rejected", "purchased", "received"].includes(image.sourcing_status ?? ""))) return null;
  return image.object_key;
}

export interface VipPublicPreview {
  id: string;
  title: string;
  description: string;
  vipPriceAmount: string | null;
  vipPriceCurrency: string | null;
  imageIds: string[];
  interested: boolean;
}

interface PublicPreviewRow {
  id: string;
  title: string;
  description: string;
  vip_price_amount: string | null;
  vip_price_currency: string | null;
  image_ids: string[];
  interested: boolean;
}

export async function listVisibleVipPreviews(customerId: string): Promise<VipPublicPreview[]> {
  try {
    const result = await query<PublicPreviewRow>(
      `SELECT p.id, p.title, p.description, p.vip_price_amount,
              p.vip_price_currency,
              COALESCE(images.image_ids, ARRAY[]::uuid[]) AS image_ids,
              EXISTS (
                SELECT 1 FROM sebo.vip_interests vi
                WHERE vi.preview_id = p.id AND vi.customer_id = $1
                  AND vi.withdrawn_at IS NULL
              ) AS interested
       FROM sebo.vip_previews p
       LEFT JOIN sebo.sourcing_candidates sc ON sc.id = p.sourcing_candidate_id
       LEFT JOIN LATERAL (
         SELECT array_agg(i.id ORDER BY i.sort_order, i.created_at) AS image_ids
         FROM sebo.vip_preview_images i WHERE i.preview_id = p.id
       ) images ON true
       WHERE p.status = 'visible'
         AND (p.sourcing_candidate_id IS NULL
              OR sc.status NOT IN ('rejected', 'purchased', 'received'))
       ORDER BY p.freigegeben_am DESC NULLS LAST, p.erstellt_am DESC`,
      [customerId],
    );
    return result.rows.map((row) => ({
      id: row.id,
      title: row.title,
      description: row.description,
      vipPriceAmount: row.vip_price_amount,
      vipPriceCurrency: row.vip_price_currency,
      imageIds: row.image_ids,
      interested: row.interested,
    }));
  } catch {
    return [];
  }
}

export async function setVipMembership(adminId: string, customerId: string, active: boolean): Promise<void> {
  await withTransaction(async (client) => {
    const customer = await client.query<{ id: string }>(
      `SELECT id FROM sebo.customers
       WHERE id = $1 AND (NOT $2::boolean OR telegram_chat_id IS NOT NULL) FOR UPDATE`,
      [customerId, active],
    );
    if (!customer.rows[0]) throw new Error("VIP customer has no Telegram binding");

    if (active) {
      await client.query(
        `INSERT INTO sebo.vip_memberships (customer_id, granted_by)
         VALUES ($1, $2)
         ON CONFLICT (customer_id) DO UPDATE SET
           granted_by = EXCLUDED.granted_by, granted_at = now(),
           revoked_by = NULL, revoked_at = NULL`,
        [customerId, adminId],
      );
    } else {
      await client.query(
        `UPDATE sebo.vip_memberships
         SET revoked_by = $2, revoked_at = now()
         WHERE customer_id = $1 AND revoked_at IS NULL`,
        [customerId, adminId],
      );
    }
  });
}

// Admin callers authenticate before reading this state. Navigation flags never
// authorize customer reads or mutations; those use requireVipCustomer.
export async function isVipMember(customerId: string): Promise<boolean> {
  const result = await query(
    "SELECT 1 FROM sebo.vip_memberships WHERE customer_id = $1 AND revoked_at IS NULL", [customerId],
  );
  return result.rows.length === 1;
}

// Both identity values must come exclusively from requireVipCustomer. Preserve
// the authenticated Telegram identity until the locked mutation, not just its
// earlier customer ID: that customer's binding can change while we wait.
export async function setVipInterest(customerId: string, previewId: string, active: boolean, tgId: number): Promise<void> {
  await withTransaction(async client => {
    // Same customer-first lock order as membership writes, so an already
    // committed revocation cannot be overtaken by an in-flight action.
    const customer = await client.query(
      "SELECT id FROM sebo.customers WHERE id = $1 AND telegram_chat_id = $2 FOR UPDATE", [customerId, tgId],
    );
    if (!customer.rows[0]) throw new Error("VIP unavailable");
    const membership = await client.query(
      "SELECT id FROM sebo.vip_memberships WHERE customer_id = $1 AND revoked_at IS NULL FOR UPDATE", [customerId],
    );
    if (!membership.rows[0]) throw new Error("VIP unavailable");
    const preview = await client.query<{ sourcing_candidate_id: string | null }>(
      "SELECT sourcing_candidate_id FROM sebo.vip_previews WHERE id = $1 AND status = 'visible' FOR UPDATE", [previewId],
    );
    if (!preview.rows[0]) throw new Error("Preview unavailable");
    const sourceId = preview.rows[0].sourcing_candidate_id;
    if (sourceId) {
      const source = await client.query(
        "SELECT id FROM sebo.sourcing_candidates WHERE id = $1 AND status NOT IN ('rejected', 'purchased', 'received') FOR SHARE", [sourceId],
      );
      if (!source.rows[0]) throw new Error("Preview unavailable");
    }
    if (active) {
      await client.query(
        `INSERT INTO sebo.vip_interests (preview_id, customer_id)
         VALUES ($1, $2) ON CONFLICT (preview_id, customer_id)
         DO UPDATE SET withdrawn_at = NULL`, [previewId, customerId],
      );
    } else {
      await client.query(
        `UPDATE sebo.vip_interests SET withdrawn_at = now()
         WHERE preview_id = $1 AND customer_id = $2 AND withdrawn_at IS NULL`, [previewId, customerId],
      );
    }
  });
}
