import { query, withTransaction } from '@/lib/db';
import { loadBroadcastBotToken } from './neuheiten';
import { channelPhotoUrls, channelPhotosSql, sendChannelPhotos, type ChannelPhoto } from './channel-photos';

interface GalleryPost {
  id: string; chat_id: string; content_kind: string | null; state: string;
  media_messages?: ChannelPhoto[]; media_sync_state?: string;
}
type Result = { ok: true } | { ok: false; error: string };
const uncertain = 'Отправка дополнительных фото не подтверждена. Проверьте раздел «Канал»; автоматический повтор заблокирован, чтобы не создать дубликаты.';

/** New sends need a committed claim BEFORE the network request. Unlike edits,
 * a Telegram send cannot safely be repeated after a lost acknowledgement. */
export async function appendChannelGallery(productId: string): Promise<Result> {
  const claim = await withTransaction(async client => {
    const product = (await client.query<{ bilder: string[]; hauptbild_url: string | null; aktiv: boolean; verkauft: boolean; lagerbestand: number; b2c_mode: string }>(
      `SELECT p.aktiv,p.verkauft,p.lagerbestand,p.b2c_mode,p.hauptbild_url,${channelPhotosSql}
       FROM sebo.produkte p WHERE p.id=$1 FOR UPDATE OF p`, [productId])).rows[0];
    if (!product || !product.aktiv || product.verkauft || product.lagerbestand <= 0 || !['visible', 'teaser'].includes(product.b2c_mode)) return { plans: [] };
    const posts = (await client.query<GalleryPost>(`SELECT id,chat_id,content_kind,state,media_messages,media_sync_state
      FROM sebo.telegram_product_posts WHERE produkt_id=$1 AND state <> 'removed' ORDER BY id FOR UPDATE`, [productId])).rows;
    const plans: { post: GalleryPost; urls: string[] }[] = [];
    for (const post of posts) {
      if (post.state !== 'sent') continue; // Main synchronizer reports ambiguous initial publications.
      if (!['photo', 'text', 'album'].includes(post.content_kind ?? '')) return { error: 'Тип старой публикации неизвестен. Проверьте её в разделе «Канал» перед отправкой фото.', plans: [] };
      if (post.media_sync_state && post.media_sync_state !== 'idle') return { error: uncertain, plans: [] };
      const photos = channelPhotoUrls(product);
      const desired = post.content_kind === 'photo' ? photos.slice(1) : photos;
      const missing = desired.slice(post.media_messages?.length ?? 0);
      if (missing.length) plans.push({ post, urls: missing });
    }
    if (!plans.length) return { plans };
    const token = await loadBroadcastBotToken(client.query.bind(client) as typeof query);
    if (!token) return { error: 'Бот не настроен. Фото сохранены, но не отправлены в канал.', plans: [] };
    for (const { post } of plans) await client.query("UPDATE sebo.telegram_product_posts SET media_sync_state='sending' WHERE id=$1", [post.id]);
    return { plans, token };
  });
  if (claim.error) return { ok: false, error: claim.error };
  for (let i = 0; i < claim.plans.length; i++) {
    const { post, urls } = claim.plans[i];
    try {
      // Each batch revalidates visibility and commits its ledger under the SAME
      // product lock. No nested pool checkout, and no stale sends after a hide.
      let more = urls.length > 0;
      while (more) more = await withTransaction(async client => {
        const current = (await client.query<{ bilder: string[]; hauptbild_url: string | null; aktiv: boolean; verkauft: boolean; lagerbestand: number; b2c_mode: string }>(
          `SELECT p.aktiv,p.verkauft,p.lagerbestand,p.b2c_mode,p.hauptbild_url,${channelPhotosSql}
           FROM sebo.produkte p WHERE p.id=$1 FOR UPDATE OF p`, [productId])).rows[0];
        const stored = (await client.query<GalleryPost>('SELECT id,chat_id,content_kind,state,media_messages,media_sync_state FROM sebo.telegram_product_posts WHERE id=$1 FOR UPDATE', [post.id])).rows[0];
        if (!stored || stored.state !== 'sent' || stored.media_sync_state !== 'sending' || !['photo', 'text', 'album'].includes(stored.content_kind ?? '')) throw new Error('Gallery claim changed');
        const visible = current?.aktiv && !current.verkauft && current.lagerbestand > 0 && ['visible', 'teaser'].includes(current.b2c_mode);
        const all = visible ? channelPhotoUrls(current) : [];
        const desired = stored.content_kind === 'photo' ? all.slice(1) : all;
        const batch = desired.slice(stored.media_messages?.length ?? 0, (stored.media_messages?.length ?? 0) + 10);
        if (!batch.length) {
          await client.query("UPDATE sebo.telegram_product_posts SET media_sync_state='idle' WHERE id=$1", [post.id]);
          return false;
        }
        await sendChannelPhotos(claim.token!, post.chat_id, batch, async photos => {
          await client.query('UPDATE sebo.telegram_product_posts SET media_messages=media_messages || $2::jsonb WHERE id=$1', [post.id, JSON.stringify(photos)]);
        });
        return true;
      });
    } catch {
      await query("UPDATE sebo.telegram_product_posts SET media_sync_state='uncertain' WHERE id=$1", [post.id]);
      for (const unstarted of claim.plans.slice(i + 1)) {
        await query("UPDATE sebo.telegram_product_posts SET media_sync_state='idle' WHERE id=$1", [unstarted.post.id]);
      }
      return { ok: false, error: uncertain };
    }
  }
  return { ok: true };
}
