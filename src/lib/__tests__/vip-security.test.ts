import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { __setPoolForTesting } from "@/lib/db";
import * as vip from "@/lib/db/vip";
import { customerTelegramLoesen } from "@/lib/db/customer-telegram";
import { signWebAppSession, TG_COOKIE_NAME } from "@/lib/telegram/webapp-session";
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from "./test-db";

// Keep signing, cookie verification, authorization, SQL and storage code real.
// Only the Next request context and external storage HTTP transport are replaced.
const requestCookies = vi.hoisted(() => new Map<string, { value: string }>());
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (name: string) => requestCookies.get(name) }) }));
vi.mock("@/app/(telegram)/tg/auth-gate", () => ({ TelegramAuthGate: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh() {} }) }));

describe.skipIf(!testDbAvailable())("VIP security across signed session, database and media boundaries", () => {
  let admin: string; let customer: string; let preview: string; let image: string; let key: string;
  let tgId: number; let adminTgId: number; let title: string; let sourceUrl: string;
  const imageBytes = new Uint8Array([82, 73, 70, 70, 86, 73, 80]);
  const db = () => getTestPool()!;
  const signIn = (role: "admin" | "customer", id: string, telegramId: number) => {
    requestCookies.set(TG_COOKIE_NAME, { value: signWebAppSession(role, id, 3600, telegramId) });
  };
  beforeAll(async () => { await setupTestSchema(); __setPoolForTesting(db()); }, 60000);
  afterAll(async () => { __setPoolForTesting(null); await teardownTestDb(); });
  beforeEach(async () => {
    vi.stubGlobal("React", React);
    vi.stubEnv("AUTH_SECRET", "vip-security-test-only-signing-secret");
    vi.stubEnv("SUPABASE_URL", "https://storage.test.invalid");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-only-storage-secret");
    vi.stubEnv("SUPABASE_VIP_BUCKET", "vip-previews");
    requestCookies.clear();
    adminTgId = Math.floor(Math.random() * 1e12);
    tgId = adminTgId + 1;
    admin = (await db().query("INSERT INTO sebo.benutzer (email,passwort_hash,telegram_chat_id) VALUES ($1,'test',$2) RETURNING id", [randomUUID() + "@test.invalid", adminTgId])).rows[0].id;
    customer = (await db().query("INSERT INTO sebo.customers (email,telegram_chat_id) VALUES ($1,$2) RETURNING id", [randomUUID() + "@test.invalid", tgId])).rows[0].id;
    await vip.setVipMembership(admin, customer, true);
    sourceUrl = `https://www.vinted.de/items/${randomUUID()}-private-source`;
    preview = await vip.createVipDraft(admin, sourceUrl);
    title = `Public porcelain ${preview}`;
    await vip.saveVipDraft(admin, preview, { title, description: "Reviewed customer description", vipPriceAmount: null, vipPriceCurrency: null, imageRightsConfirmed: true });
    await db().query("UPDATE sebo.vip_previews SET interne_notiz='SECRET-INTERNAL-NOTE' WHERE id=$1", [preview]);
    const source = (await db().query(`INSERT INTO sebo.sourcing_candidates
      (source_platform,source_url,titel,asking_price,asking_currency,asking_rate_to_kzt,
       shipping_currency,shipping_rate_to_kzt,estimated_sale_price,sale_currency,sale_rate_to_kzt,status,notizen)
      VALUES ('vinted',$1,'SECRET-SOURCING-TITLE',987654.32,'EUR',1,'EUR',1,999999,'EUR',1,'candidate','SECRET-SOURCING-NOTE') RETURNING id`, [sourceUrl])).rows[0].id;
    await db().query("UPDATE sebo.vip_previews SET sourcing_candidate_id=$2 WHERE id=$1", [preview, source]);
    key = `vip/${preview}/${randomUUID()}.webp`;
    image = await vip.addVipPreviewImage(preview, async () => ({ key, contentType: "image/webp", size: imageBytes.length }));
    expect(await vip.publishVipPreview(admin, preview)).toBe(true);
    signIn("customer", customer, tgId);
    vi.stubGlobal("fetch", async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url) !== `https://storage.test.invalid/storage/v1/object/vip-previews/${key}`
          || init?.method !== "GET" || new Headers(init.headers).get("authorization") !== "Bearer test-only-storage-secret") {
        throw new Error("Unexpected outbound request");
      }
      return new Response(imageBytes);
    });
  });
  afterEach(() => { __setPoolForTesting(db()); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); requestCookies.clear(); });
  async function html() {
    const { default: Page } = await import("@/app/(telegram)/tg/vip/page");
    return renderToStaticMarkup(await Page());
  }
  async function interest(active = true) {
    const { setVipInterestAction } = await import("@/app/(telegram)/tg/vip/actions");
    return setVipInterestAction(preview, active);
  }
  async function media(method: "GET" | "HEAD") {
    const route = await import("@/app/api/telegram/vip/images/[id]/route");
    return route[method](new Request(`https://app.test/api/telegram/vip/images/${image}`, { method }), { params: Promise.resolve({ id: image }) });
  }
  async function assertNoBytes(status: number) {
    for (const method of ["GET", "HEAD"] as const) {
      const response = await media(method);
      expect(response.status).toBe(status);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect((await response.arrayBuffer()).byteLength).toBe(0);
    }
  }
  const history = async () => (await db().query("SELECT * FROM sebo.vip_interests WHERE preview_id=$1", [preview])).rows;
  function assertPublic(serialized: string) {
    for (const forbidden of ["source_url", "source_platform", "asking_price", "notizen", "interne_notiz", "object_key", "reviewToken", "vinted", sourceUrl, key, "987654.32", "SECRET-"]) {
      expect(serialized).not.toContain(forbidden);
    }
  }
  it("serializes only the curated card in JSON and rendered HTML despite populated private fields", async () => {
    const card = (await vip.listVisibleVipPreviews(customer)).find(row => row.id === preview);
    expect(card).toEqual({ id: preview, title, description: "Reviewed customer description", vipPriceAmount: null, vipPriceCurrency: null, imageIds: [image], interested: false });
    assertPublic(JSON.stringify(card));
    const markup = await html();
    expect(markup).toContain(title);
    expect(markup).toContain(`/api/telegram/vip/images/${image}`);
    assertPublic(markup);
  });
  it.each(["absent", "forged", "expired", "foreign"])("refuses a direct image URL, feed and action with an %s cookie", async kind => {
    requestCookies.clear();
    if (kind === "forged") requestCookies.set(TG_COOKIE_NAME, { value: "forged.invalid" });
    if (kind === "expired") requestCookies.set(TG_COOKIE_NAME, { value: signWebAppSession("customer", customer, -60, tgId) });
    if (kind === "foreign") signIn("customer", customer, tgId + 100);
    await assertNoBytes(403);
    expect(await html()).not.toContain(title);
    expect((await interest()).ok).toBe(false);
    expect(await history()).toEqual([]);
  });
  it.each(["revocation", "withdrawal"])("stops subsequent GET/HEAD, feed and interest after %s, preserving history", async change => {
    expect(await html()).toContain(title);
    expect(await interest()).toEqual({ ok: true });
    const before = await history();
    const response = await media("GET");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(imageBytes);
    assertPublic(JSON.stringify(Array.from(response.headers.entries())));
    const head = await media("HEAD");
    expect(head.status).toBe(200);
    assertPublic(JSON.stringify(Array.from(head.headers.entries())));
    if (change === "revocation") await vip.setVipMembership(admin, customer, false);
    else await vip.withdrawVipPreview(admin, preview);
    await assertNoBytes(change === "revocation" ? 403 : 404);
    expect(await html()).not.toContain(title);
    expect((await interest()).ok).toBe(false);
    expect((await interest(false)).ok).toBe(false);
    expect(await history()).toEqual(before);
    // An active, currently bound admin may still inspect private withdrawn media.
    signIn("admin", admin, adminTgId);
    expect((await media("GET")).status).toBe(200);
  });
  it("keeps feed, media and interest denied after unlink, revoke and relink", async () => {
    expect(await html()).toContain(title);
    await customerTelegramLoesen(customer);
    await expect(vip.setVipMembership(admin, customer, true)).rejects.toThrow();
    await vip.setVipMembership(admin, customer, false);
    await db().query("UPDATE sebo.customers SET telegram_chat_id=$2 WHERE id=$1", [customer, tgId]);
    expect(await vip.isVipMember(customer)).toBe(false);
    expect(await html()).not.toContain(title);
    await assertNoBytes(403);
    expect((await interest()).ok).toBe(false);
    expect(await history()).toEqual([]);
  });
  it("fails closed when the database connection is unavailable", async () => {
    const closed = new Pool();
    await closed.end();
    __setPoolForTesting(closed);
    vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await assertNoBytes(403);
      expect(await html()).not.toContain(title);
      expect((await interest()).ok).toBe(false);
    } finally { __setPoolForTesting(db()); }
    expect(await history()).toEqual([]);
  });
  it("fails closed on content SQL failure after authorization, before any interest write", async () => {
    // A real missing relation isolates content failures from the still-working membership gate.
    await db().query("ALTER TABLE sebo.vip_previews RENAME TO vip_previews_security_unavailable");
    vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await assertNoBytes(503);
      expect(await html()).not.toContain(title);
      const result = await interest();
      expect(result.ok).toBe(false);
      assertPublic(JSON.stringify(result));
      expect(JSON.stringify(result)).not.toContain("relation");
      expect(await history()).toEqual([]);
    } finally {
      await db().query("ALTER TABLE sebo.vip_previews_security_unavailable RENAME TO vip_previews");
    }
  });
});
