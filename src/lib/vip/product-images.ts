import { withTransaction } from '@/lib/db';
import { readVipImage } from '@/lib/storage/vip-private';
import { bildVerarbeiten } from '@/lib/storage/upload';

/** Explicit release to public product storage, never part of viewing/converting a VIP card. */
export async function releaseVipProductImages(previewId: string, reviewedImageIds: string[]) {
  return withTransaction(async client => {
    const preview = (await client.query<{ produkt_id: string | null; image_rights_confirmed: boolean }>(
      'SELECT produkt_id, image_rights_confirmed FROM sebo.vip_previews WHERE id=$1 FOR UPDATE', [previewId])).rows[0];
    if (!preview?.produkt_id || !preview.image_rights_confirmed) throw new Error('Image release unavailable');
    await client.query('SELECT id FROM sebo.produkte WHERE id=$1 FOR UPDATE', [preview.produkt_id]);
    const images = (await client.query<{ id: string; object_key: string }>(
      'SELECT id, object_key FROM sebo.vip_preview_images WHERE preview_id=$1 ORDER BY sort_order, created_at', [previewId])).rows;
    if (JSON.stringify(images.map(image => image.id)) !== JSON.stringify(reviewedImageIds)) throw new Error('Images changed');
    const current = (await client.query<{ n: number; last: number }>(
      'SELECT COUNT(*)::int AS n, COALESCE(MAX(sortierung),-1)::int AS last FROM sebo.produktbilder WHERE produkt_id=$1', [preview.produkt_id])).rows[0];
    let added = 0;
    for (const image of images) {
      const existing = await client.query('SELECT 1 FROM sebo.vip_product_image_transfers WHERE preview_image_id=$1 AND produkt_id=$2', [image.id, preview.produkt_id]);
      if (existing.rows.length) continue;
      const bytes = await readVipImage(image.object_key);
      const file = new File([new Uint8Array(bytes)], 'product.webp', { type: 'image/webp' });
      const upload = await bildVerarbeiten(file);
      const inserted = await client.query<{ id: string }>(`INSERT INTO sebo.produktbilder
        (produkt_id, url, url_thumb, url_medium, url_large, format, sortierung, ist_hauptbild, dateigroesse, breite, hoehe, sha256)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
      [preview.produkt_id, upload.url, upload.url_thumb, upload.url_medium, upload.url_large,
        upload.format, current.last + added + 1, current.n === 0 && added === 0,
        upload.dateigroesse, upload.breite, upload.hoehe, upload.sha256]);
      await client.query('INSERT INTO sebo.vip_product_image_transfers(preview_image_id, produkt_id, product_image_id) VALUES ($1,$2,$3)', [image.id, preview.produkt_id, inserted.rows[0].id]);
      added++;
    }
    return preview.produkt_id;
  });
}
