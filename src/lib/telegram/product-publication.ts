import { withTransaction } from "@/lib/db";
import { revalidatePublicCatalogCache } from "@/lib/cache/public-catalog";
import { publicationMissing } from "@/app/(telegram)/tg/admin/produkte/[id]/editor-model";
import { produktAktualisieren } from '@/lib/db/produkte';
import type { ProduktUpdateInput } from '@/lib/utils/validierung';
import type { query } from '@/lib/db';

/** Shares the product-row lock with Telegram photo attachment. A photo arriving
 * after this commits is retained for retry rather than changing the live gallery. */
export async function publishReviewedTelegramProduct(id: string, imageIds: string[], fields?: ProduktUpdateInput): Promise<void> {
  await withTransaction(async client => {
    const product = (await client.query<{ name: string; preis: number; kategorie_id: number | null; archived_at?: string | null }>(
      `SELECT name,preis,kategorie_id,NULLIF(meta->>'admin_archived_at','') AS archived_at FROM sebo.produkte WHERE id=$1 FOR UPDATE`, [id],
    )).rows[0];
    if (!product) throw new Error("Товар не найден. Обновите страницу.");
    if (product.archived_at) throw new Error('Товар в архиве. Сначала верните его из архива в рабочий список.');

    const images = (await client.query<{ id: string }>(
      `SELECT id FROM sebo.produktbilder WHERE produkt_id=$1 ORDER BY id`, [id],
    )).rows.map(row => row.id).sort();
    const reviewed = [...imageIds].sort();
    if (new Set(reviewed).size !== reviewed.length || reviewed.length !== images.length ||
        reviewed.some((imageId, i) => imageId !== images[i])) {
      throw new Error("Фото изменились после проверки. Обновите страницу и проверьте товар ещё раз.");
    }
    const missing = publicationMissing({ ...product, ...fields }, images.length);
    if (missing.length) throw new Error(missing.join(" · "));
    const pending = await client.query(
      `SELECT r.id FROM sebo.tg_photo_receipts r
       JOIN sebo.tg_photo_groups g ON g.id=r.group_id
       WHERE g.produkt_id=$1 AND r.status='pending' LIMIT 1`, [id],
    );
    if (pending.rows.length) {
      throw new Error("Фото ещё обрабатываются. Дождитесь загрузки, обновите страницу и проверьте товар ещё раз.");
    }
    if (fields) await produktAktualisieren(id, fields, client.query.bind(client) as typeof query, false);
    await client.query(
      `UPDATE sebo.produkte SET aktiv=true, b2c_mode='visible',
       veroeffentlicht_am=COALESCE(veroeffentlicht_am,now()), aktualisiert_am=now() WHERE id=$1`, [id],
    );
  });
  revalidatePublicCatalogCache();
}
