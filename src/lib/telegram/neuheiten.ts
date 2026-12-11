import { productLocationLabel } from "@/lib/product-location";
import { query, withTransaction } from "@/lib/db";
import { katalogProdukte } from "@/lib/db/produkte-public";
import { kontaktKanaeleLaden } from "@/lib/db/kontakt-kanaele";
import { sendMessage, sendPhoto, sendVideo, type InlineKeyboardMarkup } from "./client";
import { getSiteUrl } from "@/lib/site-url";
import { formatPreis } from "@/lib/utils/preis";
import { escapeHtml } from "@/lib/utils/escape-html";
import type { ProduktListItem } from "@/types/produkt";
import { channelPhotosSql, channelPhotoUrls, sendChannelPhotos } from './channel-photos';
export { neuheitenRichMessage } from "./rich-messages";

/* ──────────────────────────────────────────────────────────────────────────
 * Neuheiten — /neu-Befehl + New-Arrivals-Broadcast in den Telegram-Kanal
 *
 * Zwei Wege:
 *  1. /neu (privater Bot-Chat): neueste Stücke als Liste mit web_app-Buttons
 *     (öffnen die Mini-App direkt beim Produkt). web_app-Buttons gehen NUR in
 *     privaten Chats.
 *  2. Kanal-Broadcast: ein Foto-Post je Stück in den öffentlichen Kanal
 *     (@channel). In Kanälen sind NUR url-Buttons erlaubt → Link auf die
 *     privaten Bot mit Produktkontext (Website als Fallback).
 * ────────────────────────────────────────────────────────────────────────── */

/** Bot-Token aus kanal_konten (gleicher Bot wie Notifications). */
export async function loadBroadcastBotToken(execute: typeof query = query): Promise<string | null> {
  return (await loadBroadcastBotAccount(execute))?.access_token ?? null;
}

async function loadBroadcastBotAccount(execute: typeof query = query): Promise<{ access_token: string | null; username: string | null } | null> {
  try {
    const r = await execute<{ access_token: string | null; username: string | null }>(
      `SELECT access_token, username FROM sebo.kanal_konten
       WHERE kanal = 'telegram' AND aktiv = true
       ORDER BY id DESC LIMIT 1`,
    );
    return r.rows[0] ?? null;
  } catch {
    return null;
  }
}

/** Neueste, öffentlich sichtbare Stücke. */
export async function neuheitenLaden(limit = 6): Promise<ProduktListItem[]> {
  const { items } = await katalogProdukte({ sortierung: "neu", limit }).catch(() => ({ items: [] as ProduktListItem[] }));
  return items;
}

/**
 * /neu-Antwort: Text + web_app-Keyboard (ein Button je Stück → Mini-App).
 * `kaufenAktiv` steuert nur das Label des Sammel-Buttons (Vitrine/Shop).
 */
export function neuheitenNachricht(
  items:       ProduktListItem[],
  siteBase:    string,
  kaufenAktiv = true,
): { text: string; keyboard: InlineKeyboardMarkup } {
  if (items.length === 0) {
    return {
      text: "✦ <b>New Arrivals</b>\n\n<i>No new arrivals yet — please check back soon.</i>",
      keyboard: { inline_keyboard: [[{ text: kaufenAktiv ? "🛍 Open Catalog" : "🛍 Open Showcase", web_app: { url: `${siteBase}/tg` } }]] },
    };
  }

  const zeilen = items.map(p => {
    const preis = formatPreis(p.preis, (p.waehrung as "KZT"|"EUR"|"USD"|"RUB"|undefined) ?? "USD");
    const tag   = p.reserviert ? " · ⏳ reserved" : "";
    return `• <b>${escapeHtml(p.name)}</b> — ${preis}${tag}`;
  });

  const keyboard: InlineKeyboardMarkup = {
    inline_keyboard: [
      ...items.slice(0, 6).map(p => [{
        text:    `${p.name.slice(0, 40)} →`,
        web_app: { url: `${siteBase}/tg/produkt/${p.slug}` },
      }]),
      [{ text: kaufenAktiv ? "🛍 All New Arrivals" : "🛍 Full Showcase", web_app: { url: `${siteBase}/tg` } }],
    ],
  };

  return {
    text: `✦ <b>New Arrivals</b>\n\n${zeilen.join("\n")}`,
    keyboard,
  };
}

export type BroadcastErgebnis = { ok: true } | { ok: false; error: string };

/** Ein einzelnes Stück in den öffentlichen Kanal posten (Foto + url-Button). */
export async function broadcastProduktInKanal(produkt: {
  slug:          string;
  name:          string;
  preis:         number;
  waehrung?:     string | null;
  hauptbild_url: string | null;
  versandstandort?: string | null;
}): Promise<BroadcastErgebnis> {
  const account = await loadBroadcastBotAccount();
  const token = account?.access_token;
  if (!token) return { ok: false, error: "Bot is not configured (missing token)" };

  const { telegram_channel } = await kontaktKanaeleLaden();
  const ch = (telegram_channel ?? "").replace(/^@/, "").trim();
  if (!ch) return { ok: false, error: "Channel not configured (Settings → Contacts)" };

  const siteBase = getSiteUrl();
  const preis    = produkt.preis > 1 ? formatPreis(produkt.preis, (produkt.waehrung as "KZT"|"EUR"|"USD"|"RUB"|undefined) ?? "USD") : "Price on request";
  const caption  =
    `✦ <b>New Arrival</b>\n\n` +
    `<b>${escapeHtml(produkt.name)}</b>\n${preis}\n${escapeHtml(productLocationLabel(produkt.versandstandort))}`;

  let postId: string | undefined;
  try {
    const reservation = await query<{ id: string; produkt_id: string }>(`INSERT INTO sebo.telegram_product_posts(produkt_id, chat_id, original_content, content_kind)
      SELECT id, $2, $3, $4 FROM sebo.produkte WHERE slug=$1 AND aktiv=true AND verkauft=false AND lagerbestand>0 AND b2c_mode != 'hidden'
      ON CONFLICT (produkt_id, chat_id) DO NOTHING RETURNING id, produkt_id`, [produkt.slug, `@${ch}`, caption, produkt.hauptbild_url ? 'photo' : 'text']);
    postId = reservation.rows[0]?.id;
    if (!postId) {
      const existing = await query<{ state: string }>(`SELECT t.state FROM sebo.telegram_product_posts t
        JOIN sebo.produkte p ON p.id=t.produkt_id WHERE p.slug=$1 AND t.chat_id=$2`, [produkt.slug, `@${ch}`]);
      return existing.rows[0]?.state === 'sent' ? { ok: true } : { ok: false, error: 'Piece is unavailable or posting is already in progress. Check the Channel section.' };
    }
    const username = (account?.username ?? '').replace(/^@/, '');
    const productId = reservation.rows[0].produkt_id;
    const botLink = /^[a-zA-Z0-9_]{5,32}$/.test(username) && productId;
    const keyboard: InlineKeyboardMarkup = { inline_keyboard: botLink ? [
      [{ text: 'View in Galerie', url: `https://t.me/${username}?startapp=item_${productId}` }],
      [{ text: 'Inquire', url: `https://t.me/${username}?startapp=ask_${productId}` }],
    ] : [[{ text: 'View in Galerie', url: `${siteBase}/katalog/${encodeURIComponent(produkt.slug)}` }]] };
    type CurrentProduct = typeof produkt & { bilder: string[]; aktiv: boolean; verkauft: boolean; lagerbestand: number; b2c_mode: string };
    const loadCurrent = async (execute: typeof query, lock = false) => (await execute<CurrentProduct>(
      `SELECT p.name,p.slug,p.preis,p.waehrung,p.hauptbild_url,p.aktiv,p.verkauft,p.lagerbestand,p.b2c_mode,
       p.meta->>'versandstandort' AS versandstandort,${channelPhotosSql} FROM sebo.produkte p WHERE p.id=$1${lock ? ' FOR UPDATE OF p' : ''}`, [productId])).rows[0];
    const eligible = (p: CurrentProduct | undefined) => !!p && p.aktiv && !p.verkauft && p.lagerbestand > 0 && ['visible', 'teaser'].includes(p.b2c_mode);
    const photoData = await loadCurrent(query);
    const photos = channelPhotoUrls({ ...produkt, bilder: photoData?.bilder });
    if (photos.length > 1) {
      await query("UPDATE sebo.telegram_product_posts SET content_kind='album' WHERE id=$1", [postId]);
      let offset = 0;
      for (;;) {
        const sent = await withTransaction(async client => {
          const current = await loadCurrent(client.query.bind(client) as typeof query, true);
          if (!eligible(current)) return 0;
          const batch = channelPhotoUrls(current).slice(offset, offset + 10);
          if (!batch.length) return 0;
          await sendChannelPhotos(token, `@${ch}`, batch, async media => {
            await client.query('UPDATE sebo.telegram_product_posts SET media_messages=media_messages || $2::jsonb WHERE id=$1', [postId, JSON.stringify(media)]);
          });
          return batch.length;
        });
        if (!sent) break;
        offset += sent;
      }
    }
    await withTransaction(async client => {
      const current = await loadCurrent(client.query.bind(client) as typeof query, true);
      const available = eligible(current);
      const currentPrice = available && current.b2c_mode === 'visible' && Number(current.preis) > 1
        ? formatPreis(Number(current.preis), (current.waehrung ?? 'USD') as 'USD') : 'Price on request';
      const currentCaption = available
        ? `✦ <b>New Arrival</b>\n\n<b>${escapeHtml(current.name.slice(0, 300))}</b>\n${currentPrice}\n${escapeHtml(productLocationLabel(current.versandstandort))}`
        : current?.verkauft ? '✓ <b>Sold</b>' : '⏸ <b>Unavailable</b>';
      const single = available && photos.length <= 1 ? channelPhotoUrls(current)[0] : undefined;
      const options = { parse_mode: 'HTML' as const, reply_markup: available ? keyboard : { inline_keyboard: [] } };
      const message = single
        ? await sendPhoto(token, `@${ch}`, single, { caption: currentCaption, ...options })
        : await sendMessage(token, `@${ch}`, currentCaption, options);
      await client.query("UPDATE sebo.telegram_product_posts SET message_id=$2, state='sent',original_content=$3,content_kind=$4 WHERE id=$1",
        [postId, message.message_id, currentCaption, photos.length > 1 ? 'album' : single ? 'photo' : 'text']);
    });
    return { ok: true };
  } catch (err) {
    if (postId) await query("UPDATE sebo.telegram_product_posts SET state='uncertain' WHERE id=$1", [postId]).catch(() => {});
    console.error("[broadcastProduktInKanal]", err);
    return { ok: false, error: "Could not confirm delivery. Please check the channel before reposting." };
  }
}

/**
 * Auto-Broadcast beim Veröffentlichen — feuert GENAU EINMAL pro Stück.
 * Guards (alle müssen erfüllt sein): Schalter `auto_broadcast_neu` an, Stück
 * aktiv & nicht verkauft, hat ein Hauptbild, und noch nie gepostet
 * (kanal_gepostet_am IS NULL). Best-effort — wirft nie (darf den Publish-Flow
 * nicht brechen). Setzt nach Erfolg den Idempotenz-Stempel.
 */
export async function autoBroadcastBeiPublish(produktId: string): Promise<void> {
  try {
    const { autoBroadcastAktiv } = await import("@/lib/db/feature-flags");
    if (!(await autoBroadcastAktiv())) return;

    const r = await query<{
      slug: string; name: string; preis: number; waehrung: string | null; versandstandort?: string | null;
      hauptbild_url: string | null; aktiv: boolean; verkauft: boolean; bereits: string | null;
    }>(
      `SELECT p.meta->>'versandstandort' AS versandstandort, p.slug, p.name, p.preis, p.waehrung, p.aktiv, p.verkauft,
              p.kanal_gepostet_am AS bereits,
              COALESCE(p.hauptbild_url,
                (SELECT pb.url FROM sebo.produktbilder pb WHERE pb.produkt_id = p.id
                 ORDER BY pb.ist_hauptbild DESC, pb.sortierung LIMIT 1)
              ) AS hauptbild_url
         FROM sebo.produkte p WHERE p.id = $1`,
      [produktId],
    );
    const p = r.rows[0];
    if (!p || p.bereits || !p.aktiv || p.verkauft || !p.hauptbild_url) return;

    const res = await broadcastProduktInKanal({
      versandstandort: p.versandstandort, slug: p.slug, name: p.name, preis: Number(p.preis), waehrung: p.waehrung, hauptbild_url: p.hauptbild_url,
    });
    if (res.ok) {
      await query(`UPDATE sebo.produkte SET kanal_gepostet_am = now() WHERE id = $1`, [produktId]);
    }
  } catch (err) {
    console.warn("[autoBroadcastBeiPublish]", err);
  }
}

/** Idempotenz-Stempel nach manuellem Broadcast setzen (best-effort). */
export async function markKanalGepostet(produktId: string): Promise<void> {
  try {
    await query(`UPDATE sebo.produkte SET kanal_gepostet_am = now() WHERE id = $1`, [produktId]);
  } catch {/* ignore */}
}

function resolvePublicMediaUrl(siteBase: string, rawUrl: string | null | undefined): string | null {
  const value = rawUrl?.trim();
  if (!value) return null;
  if (/^https:\/\//i.test(value)) return value;
  if (value.startsWith("/")) {
    const cleanBase = siteBase.replace(/\/$/, "");
    if (/^https:\/\//i.test(cleanBase)) return `${cleanBase}${value}`;
  }
  return null;
}

export type InstagramBroadcastErgebnis =
  | { ok: true; mode: "video" | "photo" | "text" }
  | { ok: false; error: string };

/**
 * Einen kuratierten Instagram-Post in den öffentlichen Kanal posten.
 * Priorität:
 *   1. Natives Telegram-Video (falls via Admin-Bot angehängt → Autoplay im Kanal)
 *   2. Gespeichertes Cover-Foto (sendPhoto, Fallback auf Text falls Foto-URL fehlschlägt)
 *   3. Formatierte Text-Nachricht mit URL-Buttons.
 */
export async function broadcastInstagramInKanal(post: {
  permalink:               string;
  shortcode:               string;
  typ:                     string;
  titel?:                  string | null;
  kategorie_name?:         string | null;
  produkt_slug?:           string | null;
  produkt_name?:           string | null;
  thumbnail_url?:          string | null;
  produkt_bild_url?:       string | null;
  telegram_video_file_id?: string | null;
}): Promise<InstagramBroadcastErgebnis> {
  const account = await loadBroadcastBotAccount();
  const token = account?.access_token;
  if (!token) return { ok: false, error: "Bot is not configured (missing token)" };

  const { telegram_channel } = await kontaktKanaeleLaden();
  const ch = (telegram_channel ?? "").replace(/^@/, "").trim();
  if (!ch) return { ok: false, error: "Channel not configured (Settings → Contacts)" };

  const siteBase  = getSiteUrl();
  const typLabel  = post.typ === "reel" ? "Reel" : post.typ === "tv" ? "IGTV" : "Post";
  const titel     = (post.titel?.trim() || post.shortcode).slice(0, 700);
  const katLine   = post.kategorie_name ? `\n<i>${escapeHtml(post.kategorie_name)}</i>` : "";

  const text =
    `✦ <b>From Instagram</b>\n\n` +
    `<b>${escapeHtml(titel)}</b>${katLine}`;

  const buttons: { text: string; url: string }[][] = [
    [{ text: `Open ${typLabel} in Instagram →`, url: post.permalink }],
  ];
  if (post.produkt_slug && post.produkt_name) {
    buttons.push([{
      text: `View Piece: ${post.produkt_name.slice(0, 40)} →`,
      url:  `${siteBase}/katalog/${encodeURIComponent(post.produkt_slug)}`,
    }]);
  }
  const username = (account?.username ?? "").replace(/^@/, "");
  if (/^[a-zA-Z0-9_]{5,32}$/.test(username)) {
    buttons.push([{
      text: "Full Feed in Galerie →",
      url:  `https://t.me/${username}?startapp=instagram`,
    }]);
  }

  const keyboard: InlineKeyboardMarkup = { inline_keyboard: buttons };

  try {
    const videoFileId = post.telegram_video_file_id?.trim();
    if (videoFileId) {
      await sendVideo(token, `@${ch}`, videoFileId, {
        caption: text.slice(0, 1024),
        parse_mode: "HTML",
        supports_streaming: true,
        reply_markup: keyboard,
      });
      return { ok: true, mode: "video" };
    }

    const photoUrl = resolvePublicMediaUrl(siteBase, post.thumbnail_url ?? post.produkt_bild_url);
    if (photoUrl) {
      try {
        await sendPhoto(token, `@${ch}`, photoUrl, {
          caption: text.slice(0, 1024),
          parse_mode: "HTML",
          reply_markup: keyboard,
        });
        return { ok: true, mode: "photo" };
      } catch (photoErr) {
        console.warn("[broadcastInstagramInKanal] sendPhoto fallback auf Text:", photoErr);
      }
    }

    await sendMessage(token, `@${ch}`, text, { parse_mode: "HTML", reply_markup: keyboard });
    return { ok: true, mode: "text" };
  } catch (err) {
    console.error("[broadcastInstagramInKanal]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Failed to send to channel" };
  }
}

/**
 * Spontanes Admin-Video (ohne Instagram-Link) direkt per Telegram file_id in den
 * öffentlichen Kanal posten — inklusive Katalog-/Mini-App-Button.
 */
export async function broadcastDirectVideoInKanal(opts: {
  videoFileId: string;
  caption?: string | null;
}): Promise<BroadcastErgebnis> {
  const account = await loadBroadcastBotAccount();
  const token = account?.access_token;
  if (!token) return { ok: false, error: "Bot is not configured (missing token)" };

  const { telegram_channel } = await kontaktKanaeleLaden();
  const ch = (telegram_channel ?? "").replace(/^@/, "").trim();
  if (!ch) return { ok: false, error: "Channel not configured (Settings → Contacts)" };

  const siteBase = getSiteUrl();
  const username = (account?.username ?? "").replace(/^@/, "");
  const catalogUrl = /^[a-zA-Z0-9_]{5,32}$/.test(username)
    ? `https://t.me/${username}?startapp=catalog`
    : `${siteBase}/katalog`;

  const cleanCaption = opts.caption?.trim();
  const caption = cleanCaption ? escapeHtml(cleanCaption.slice(0, 950)) : undefined;
  const keyboard: InlineKeyboardMarkup = {
    inline_keyboard: [[{ text: "Open Galerie Catalog →", url: catalogUrl }]],
  };

  try {
    await sendVideo(token, `@${ch}`, opts.videoFileId, {
      ...(caption ? { caption, parse_mode: "HTML" as const } : {}),
      supports_streaming: true,
      reply_markup: keyboard,
    });
    return { ok: true };
  } catch (err) {
    console.error("[broadcastDirectVideoInKanal]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Failed to send video to channel" };
  }
}
