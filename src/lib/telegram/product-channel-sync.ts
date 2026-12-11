import { productLocationLabel } from '@/lib/product-location';
import { query, withTransaction } from '@/lib/db';
import { broadcastProduktInKanal, loadBroadcastBotToken } from './neuheiten';
import { deleteMessage, editMessageCaption, editMessageMedia, editMessageText, type InlineKeyboardMarkup } from './client';
import { appendChannelGallery } from './product-channel-gallery';
import { channelPhotosSql, channelPhotoUrls, type ChannelPhoto } from './channel-photos';
import { escapeHtml } from '@/lib/utils/escape-html';
import { formatPreis } from '@/lib/utils/preis';
import { getSiteUrl } from '@/lib/site-url';

interface ChannelProduct {
  id: string; slug: string; name: string; preis: number; waehrung: string | null;
  hauptbild_url: string | null; aktiv: boolean; b2c_mode: string;
  verkauft: boolean; lagerbestand: number; versandstandort?: string | null;
  kurzbeschreibung?: string | null; beschreibung?: string | null;
  bilder?: string[];
}
type Result = { ok: true; posted?: boolean } | { ok: false; error: string };
const selectProduct = `SELECT p.meta->>'versandstandort' AS versandstandort,p.id,p.slug,p.name,p.preis,p.waehrung,p.aktiv,p.b2c_mode,p.verkauft,p.lagerbestand,p.kurzbeschreibung,p.beschreibung,
  COALESCE((SELECT COALESCE(b.url_large,b.url) FROM sebo.produktbilder b WHERE b.produkt_id=p.id
    ORDER BY b.ist_hauptbild DESC,b.sortierung,b.erstellt_am LIMIT 1),p.hauptbild_url) AS hauptbild_url
  ,${channelPhotosSql} FROM sebo.produkte p WHERE p.id=$1`;
const exposed = (p: ChannelProduct) => p.aktiv && ['visible', 'teaser'].includes(p.b2c_mode) && !p.verkauft && p.lagerbestand > 0;

/** Catalog is canonical. Existing message IDs are edited, never resent on save.
 * Initial sends keep the existing persistent claim/uncertain-send protection. */
export async function synchronizeProductChannel(id: string, create: boolean): Promise<Result> {
  try {
    let initialError: string | null = null;
    if (create) {
      const product = (await query<ChannelProduct>(selectProduct, [id])).rows[0];
      if (!product) return { ok: false, error: 'Piece not found' };
      if (exposed(product)) {
        const sent = await broadcastProduktInKanal({ ...product, preis: product.b2c_mode === 'visible' ? Number(product.preis) : 0 });
        if (!sent.ok) initialError = sent.error;
        else await query('UPDATE sebo.produkte SET kanal_gepostet_am=COALESCE(kanal_gepostet_am,now()) WHERE id=$1', [id]);
      }
    }
    const gallery = await appendChannelGallery(id);
    if (!gallery.ok) {
      await query('UPDATE sebo.produkte SET kanal_sync_fehler=$2 WHERE id=$1', [id, gallery.error]);
      return gallery;
    }
    return await withTransaction(async client => {
      // Read again under lock: a concurrent hide/edit must win over stale send data.
      const product = (await client.query<ChannelProduct>(`${selectProduct} FOR UPDATE OF p`, [id])).rows[0];
      if (!product) return { ok: false, error: 'Piece not found' };
      const finish = async (result: Result): Promise<Result> => {
        await client.query(`UPDATE sebo.produkte SET kanal_sync_fehler=$2,
          kanal_sync_am=CASE WHEN $2::text IS NULL THEN now() ELSE kanal_sync_am END WHERE id=$1`,
        [id, result.ok ? null : result.error]);
        return result;
      };
      const posts = (await client.query<{
        id: string; chat_id: string; message_id: number | null; state: string; content_kind: string | null;
        media_messages?: ChannelPhoto[]; media_sync_state?: string;
      }>(`SELECT id,chat_id,message_id,state,content_kind,media_messages,media_sync_state FROM sebo.telegram_product_posts
        WHERE produkt_id=$1 AND state <> 'removed' ORDER BY id FOR UPDATE`, [id])).rows;
      if (!posts.length) return finish(initialError ? { ok: false, error: initialError } : { ok: true, posted: false });
      if (posts.some(post => post.state !== 'sent' || !post.message_id)) {
        return finish({ ok: false, error: 'Channel post delivery is not confirmed. Check the Channel section before reposting.' });
      }
      const token = await loadBroadcastBotToken(client.query.bind(client) as typeof query);
      if (!token) return finish({ ok: false, error: 'Bot is not configured. Piece saved in catalog; channel sync skipped.' });
      const available = exposed(product);
      const status = product.verkauft ? '✓ <b>Sold</b>' : !available ? '⏸ <b>Unavailable</b>' : '✦ <b>New Arrival</b>';
      // Bounded escaped text stays within Telegram's 1024-character caption limit.
      const name = product.name.slice(0, 300);
      const description = (product.kurzbeschreibung || product.beschreibung || '').slice(0, 600 - name.length);
      const price = product.b2c_mode === 'visible' ? formatPreis(Number(product.preis), (product.waehrung ?? 'USD') as 'USD') : 'Price on request';
      const caption = available ? `${status}\n\n<b>${escapeHtml(name)}</b>\n${price}\n${escapeHtml(productLocationLabel(product.versandstandort))}${description ? '\n\n' + escapeHtml(description) : ''}` : status;
      const username = (await client.query<{username:string | null}>(`SELECT username FROM sebo.kanal_konten
        WHERE kanal='telegram' AND aktiv=true ORDER BY id DESC LIMIT 1`)).rows[0]?.username?.replace(/^@/, '') ?? '';
      const botLink = /^[a-zA-Z0-9_]{5,32}$/.test(username);
      const keyboard: InlineKeyboardMarkup = { inline_keyboard: available ? [[{
        text: 'View in Galerie', url: botLink
          ? `https://t.me/${username}?startapp=item_${product.id}`
          : `${getSiteUrl()}/katalog/${encodeURIComponent(product.slug)}`,
      }], ...(botLink ? [[{ text: 'Inquire', url: `https://t.me/${username}?startapp=ask_${product.id}` }]] : [])] : [] };
      for (const post of posts) {
        try {
          if (available && post.media_sync_state && post.media_sync_state !== 'idle') return finish({ ok: false, error: 'Photos are still uploading or require review in the Channel section.' });
          if (available) {
            const photos = channelPhotoUrls(product);
            if (post.content_kind === 'photo' && !photos.length) return finish({ ok: false, error: 'The last photo was removed from this piece. The old single-photo post must be deleted manually in Telegram; automatic conversion to text is not supported.' });
            const desired = post.content_kind === 'photo' ? photos.slice(1) : photos;
            const known = post.media_messages ?? [];
            if (known.length < desired.length) return finish({ ok: false, error: 'New photos were added. Please retry channel sync.' });
            for (let i = 0; i < known.length; i++) {
              try {
                if (i < desired.length) {
                  // Always reconcile: an earlier edit may have succeeded before a
                  // timeout even though its ledger update did not commit.
                  await editMessageMedia(token, post.chat_id, known[i].message_id, { type: 'photo', media: desired[i] });
                }
                else await deleteMessage(token, post.chat_id, known[i].message_id);
              } catch (error) {
                if (!(error instanceof Error && (/message is not modified/i.test(error.message) || (i >= desired.length && /message to delete not found/i.test(error.message))))) throw error;
              }
            }
            await client.query('UPDATE sebo.telegram_product_posts SET media_messages=$2::jsonb WHERE id=$1',
              [post.id, JSON.stringify(known.slice(0, desired.length).map((photo, i) => ({ ...photo, url: desired[i] })))]);
          }
          if (post.content_kind === 'photo' && product.hauptbild_url && available) {
            await editMessageMedia(token, post.chat_id, post.message_id!, {
              type: 'photo', media: product.hauptbild_url, caption, parse_mode: 'HTML',
            }, { reply_markup: keyboard });
          } else if (post.content_kind === 'photo') {
            await editMessageCaption(token, post.chat_id, post.message_id!, caption, { parse_mode: 'HTML', reply_markup: keyboard });
          } else {
            await editMessageText(token, post.chat_id, post.message_id!, caption, { parse_mode: 'HTML', reply_markup: keyboard });
          }
        } catch (error) {
          if (!(error instanceof Error && /message is not modified/i.test(error.message))) {
            return finish({ ok: false, error: 'Piece saved. Could not update channel post. Telegram may prevent deleting older photos; please check the channel and retry sync.' });
          }
        }
        await client.query(`UPDATE sebo.telegram_product_posts SET original_content=$2,
          sold_marked_at=CASE WHEN $3 THEN COALESCE(sold_marked_at,now()) ELSE NULL END,
          sold_last_error=NULL WHERE id=$1`, [post.id, caption, product.verkauft]);
      }
      return finish({ ok: true, posted: true });
    });
  } catch {
    return { ok: false, error: 'Piece saved. Could not confirm channel sync; please retry.' };
  }
}
