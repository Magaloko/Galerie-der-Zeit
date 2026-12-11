import { randomUUID } from "node:crypto";
import { getFile, downloadTelegramFile, sendChatAction, sendMessage, type InlineKeyboardMarkup } from "@/lib/telegram/client";
import { bildVerarbeiten } from "@/lib/storage/upload";
import { query, withTransaction } from "@/lib/db";
import { getSiteUrl } from "@/lib/site-url";
import { formatPreis } from "@/lib/utils/preis";
import { parseCaptionPrice } from "./caption-preis";

interface TgPhotoSize { file_id: string; width: number; height: number; file_size?: number }
interface PhotoOptions {
  botToken: string; chatId: number; messageId: number; messageThreadId?: number;
  photos: TgPhotoSize[]; caption: string | null; benutzerId: string; mediaGroupId?: string | null;
}
interface Receipt { id: string; group_id: string; file_id: string; file_size: number | null; caption: string | null; status: string }
type Currency = "KZT" | "EUR" | "USD" | "RUB";
export interface ProduktAusFotoResult {
  ok: true; produktId: string; name: string; editUrl: string; live: boolean;
  preis: number | null; waehrung: Currency; received: number; stored: number;
}
export interface ProduktAusFotoError { ok: false; error: string; receiptId?: string }
const MAX_BYTES = 10 * 1024 * 1024;
const EMPTY_NAME = "Draft · Telegram";
class IntakeError extends Error {
  constructor(message: string, readonly recoverable = true) { super(message); }
}

function parseCaption(caption: string | null) {
  const lines = (caption ?? "").split("\n").map(s => s.trim()).filter(Boolean);
  // Multiple price lines are ambiguous: retain all of them for human review.
  const prices = lines.flatMap((line, i) => {
    const price = i > 0 ? parseCaptionPrice(line) : null;
    return price ? [{ ...price, i }] : [];
  });
  const price = prices.length === 1 ? prices[0] : null;
  return {
    name: lines[0]?.slice(0, 200) || EMPTY_NAME,
    preis: price?.amount ?? null,
    waehrung: price?.currency ?? "USD" as Currency,
    beschreibung: lines.filter((_, i) => i > 0 && i !== price?.i).join("\n") || null,
  };
}

/** Persist BEFORE downloading. Failure here must propagate so Telegram retries. */
async function receive(opts: PhotoOptions): Promise<Receipt> {
  const photo = [...opts.photos].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  if (!photo) throw new Error("No photo found in message.");
  if (!Number.isSafeInteger(opts.messageId)) throw new Error("Missing Telegram message ID.");
  const result = await query<Receipt>(
    `WITH g AS (
       INSERT INTO sebo.tg_photo_groups (bot_id, chat_id, group_key, benutzer_id)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (bot_id, chat_id, group_key) DO UPDATE SET group_key = EXCLUDED.group_key
       RETURNING id
     )
     INSERT INTO sebo.tg_photo_receipts (group_id,bot_id,chat_id,message_id,file_id,file_size,caption)
     SELECT id,$1,$2,$5,$6,$7,$8 FROM g
     ON CONFLICT (bot_id,chat_id,message_id) DO UPDATE SET message_id = EXCLUDED.message_id
     RETURNING *`,
    [opts.botToken.split(":")[0], opts.chatId, opts.mediaGroupId ? `album:${opts.mediaGroupId}` : `message:${opts.messageId}`,
      opts.benutzerId, opts.messageId, photo.file_id, photo.file_size ?? null, opts.caption?.trim() || null],
  );
  return result.rows[0];
}

/** Network/storage work stays outside the short DB transaction. Duplicate deliveries
 * may produce unused storage objects, but DB product/image/receipt commit atomically. */
async function processReceipt(botToken: string, receipt: Receipt): Promise<ProduktAusFotoResult | ProduktAusFotoError> {
  try {
    let image: Awaited<ReturnType<typeof bildVerarbeiten>> | undefined;
    if (receipt.status !== "done") {
      if ((receipt.file_size ?? 0) > MAX_BYTES) throw new Error("Photo is too large (max 10 MB).");
      const info = await getFile(botToken, receipt.file_id);
      if (!info.file_path) throw new Error("Could not fetch file from Telegram.");
      const buffer = await downloadTelegramFile(botToken, info.file_path);
      if (buffer.byteLength > MAX_BYTES) throw new Error("Photo is too large (max 10 MB).");
      image = await bildVerarbeiten(new File([new Uint8Array(buffer)], "telegram.jpg", { type: "image/jpeg" }));
    }
    return await withTransaction(async client => {
      // Every album writer takes this lock; no timeout-based follower loss.
      const group = (await client.query<{ produkt_id: string | null; caption_applied: boolean }>(
        `SELECT * FROM sebo.tg_photo_groups WHERE id=$1 FOR UPDATE`, [receipt.group_id],
      )).rows[0];
      const current = (await client.query<Receipt>(
        `SELECT * FROM sebo.tg_photo_receipts WHERE id=$1 FOR UPDATE`, [receipt.id],
      )).rows[0];
      const caption = (await client.query<{ caption: string }>(
        `SELECT caption FROM sebo.tg_photo_receipts WHERE group_id=$1 AND caption IS NOT NULL ORDER BY message_id LIMIT 1`, [receipt.group_id],
      )).rows[0]?.caption ?? null;
      const fields = parseCaption(caption);
      let produktId = group.produkt_id;
      const isFirst = !produktId;
      if (produktId) {
        const existing = (await client.query<{ aktiv: boolean; b2c_mode: string }>(
          `SELECT aktiv,b2c_mode FROM sebo.produkte WHERE id=$1 FOR UPDATE`, [produktId],
        )).rows[0];
        if (!existing) throw new IntakeError("Draft was deleted. Send the photo in a new message to create a new piece.", false);
        if (current.status !== "done" && (existing.aktiv || existing.b2c_mode !== "hidden")) {
          throw new IntakeError("Hide the piece in the editor before adding the remaining photos, then tap “Retry”.");
        }
      }
      if (!produktId) {
        if (!image) throw new Error("Photo was already processed, but the piece is unavailable.");
        const created = await client.query<{ id: string }>(
          `INSERT INTO sebo.produkte
           (name,slug,artikel_code,beschreibung,preis,waehrung,zustand,lagerbestand,aktiv,b2c_mode,featured,verkauft,hauptbild_url,meta)
           VALUES ($1,$2,sebo.next_artikel_code(),$3,$4,$5,'gut',1,false, 'hidden',false,false,$6,$7::jsonb) RETURNING id`,
          [fields.name, `telegram-${randomUUID()}`, fields.beschreibung, fields.preis ?? 1, fields.waehrung, image.url,
            JSON.stringify({ telegram_price_missing: fields.preis === null })],
        );
        produktId = created.rows[0].id;
        await client.query(`UPDATE sebo.tg_photo_groups SET produkt_id=$2,caption_applied=$3 WHERE id=$1`, [receipt.group_id, produktId, !!caption]);
      } else if (!group.caption_applied && caption) {
        // Never overwrite an admin's edited or published product with a late caption.
        await client.query(
          `UPDATE sebo.produkte SET name=$2,beschreibung=$3,preis=$4,waehrung=$5,
           meta=COALESCE(meta,'{}'::jsonb) || $6::jsonb
           WHERE id=$1 AND name=$7 AND preis=1 AND beschreibung IS NULL AND aktiv=false AND b2c_mode='hidden' AND waehrung='USD' AND aktualisiert_am=erstellt_am`,
          [produktId, fields.name, fields.beschreibung, fields.preis ?? 1, fields.waehrung,
            JSON.stringify({ telegram_price_missing: fields.preis === null }), EMPTY_NAME],
        );
        await client.query(`UPDATE sebo.tg_photo_groups SET caption_applied=true WHERE id=$1`, [receipt.group_id]);
      }
      if (current.status !== "done") {
        if (!image) throw new Error("Please retry processing this photo.");
        await client.query(
          `INSERT INTO sebo.produktbilder
           (produkt_id,url,url_thumb,url_medium,url_large,format,alt_text,sortierung,ist_hauptbild,dateigroesse,breite,hoehe,sha256)
           VALUES ($1,$2,$3,$4,$5,$6,$7,(SELECT COALESCE(MAX(sortierung),-1)+1 FROM sebo.produktbilder WHERE produkt_id=$1),$8,$9,$10,$11,$12)`,
          [produktId,image.url,image.url_thumb ?? null,image.url_medium ?? null,image.url_large ?? null,image.format,
            fields.name,isFirst,image.dateigroesse ?? null,image.breite ?? null,image.hoehe ?? null,image.sha256 ?? null],
        );
        await client.query(`UPDATE sebo.tg_photo_receipts SET status='done',error=NULL WHERE id=$1`, [receipt.id]);
      }
      const product = (await client.query<{ name: string; preis: number; waehrung: Currency; aktiv: boolean; b2c_mode: string; meta?: { telegram_price_missing?: boolean } }>(
        `SELECT name, preis, waehrung, meta, aktiv, b2c_mode FROM sebo.produkte WHERE id=$1`, [produktId],
      )).rows[0];
      if (!product) throw new Error("Draft was deleted. Send the photo in a new message.");
      const counts = (await client.query<{ received: number; stored: number }>(
        `SELECT COUNT(*)::int AS received, COUNT(*) FILTER (WHERE status='done')::int AS stored FROM sebo.tg_photo_receipts WHERE group_id=$1`, [receipt.group_id],
      )).rows[0];
      return { ok: true, produktId, name: product.name, editUrl: `${getSiteUrl()}/admin/produkte/${produktId}/bearbeiten`,
        live: !!product.aktiv || product.b2c_mode !== "hidden", preis: product.meta?.telegram_price_missing && Number(product.preis) === 1 ? null : Number(product.preis), waehrung: product.waehrung, ...counts };
    });
  } catch (err) {
    console.error("[telegram-photo-intake] processing failed", err);
    // Do not overwrite a successful concurrent delivery's receipt state.
    await query(`UPDATE sebo.tg_photo_receipts SET status='failed',error=$2 WHERE id=$1 AND status <> 'done'`,
      [receipt.id, "Could not process photo. Please try again."]).catch(() => {});
    return { ok: false, receiptId: err instanceof IntakeError && !err.recoverable ? undefined : receipt.id, error: err instanceof IntakeError ? err.message : "Photo saved to inbox, but processing did not finish. Tap “Retry”. If the photo exceeds 10 MB, send a smaller copy." };
  }
}

export async function produktAusFotoErstellen(opts: PhotoOptions): Promise<ProduktAusFotoResult | ProduktAusFotoError> {
  return processReceipt(opts.botToken, await receive(opts));
}

export function buildErfolgsAntwort(r: ProduktAusFotoResult): { text: string; keyboard: InlineKeyboardMarkup } {
  const base = getSiteUrl();
  const price = r.preis === null
    ? "Price and currency were not recognized — please set them during review."
    : `💰 ${escapeHtml(formatPreis(r.preis, r.waehrung))} · please verify price and currency`;
  return {
    text: `✓ <b>${r.live ? "Piece Saved" : "Draft Saved"}</b>\n\n📦 ${escapeHtml(r.name)}\n${price}\n📷 Saved ${r.stored} of ${r.received} photos received.\n\n${r.live ? "Item status changed after upload. Open the editor to review." : "Hidden from buyers. Review the piece and tap “Publish” in the editor."}`,
    keyboard: { inline_keyboard: [
      [{ text: r.live ? "🔎 Open Piece" : "🔎 Review Draft", web_app: { url: `${base}/tg/admin/produkte/${r.produktId}` } }],
      [{ text: "➕ Next Piece", web_app: { url: `${base}/tg/admin/produkte/neu` } }],
      [{ text: "📥 Drafts", web_app: { url: `${base}/tg/admin/produkte?status=entwurf` } }],
    ] },
  };
}

async function reply(opts: { botToken: string; chatId: number; messageThreadId?: number }, result: ProduktAusFotoResult | ProduktAusFotoError) {
  if (!result.ok) {
    await sendMessage(opts.botToken, opts.chatId, result.error, {
      ...threadOpts(opts),
      ...(result.receiptId ? { reply_markup: { inline_keyboard: [[{ text: "↻ Retry", callback_data: `tgphoto:${result.receiptId}` }]] } } : { reply_markup: { inline_keyboard: [[{ text: "➕ New Piece", web_app: { url: `${getSiteUrl()}/tg/admin/produkte/neu` } }]] } }),
    });
    return;
  }
  const { text, keyboard } = buildErfolgsAntwort(result);
  await sendMessage(opts.botToken, opts.chatId, text, { parse_mode: "HTML", reply_markup: keyboard, ...threadOpts(opts) });
}

export async function handleAdminFoto(opts: PhotoOptions): Promise<void> {
  // Receipt failures propagate to webhook; processing failures are durable + retryable.
  const receipt = await receive(opts);
  await sendChatAction(opts.botToken, { chat_id: opts.chatId, action: "upload_photo", ...threadOpts(opts) }).catch(() => {});
  await reply(opts, await processReceipt(opts.botToken, receipt));
}

export async function retryAdminFoto(opts: {
  botToken: string; chatId: number; benutzerId: string; receiptId: string; messageThreadId?: number;
}): Promise<void> {
  const receipt = (await query<Receipt>(
    `SELECT r.* FROM sebo.tg_photo_receipts r JOIN sebo.tg_photo_groups g ON g.id=r.group_id
     WHERE r.id=$1 AND r.bot_id=$2 AND r.chat_id=$3 AND g.benutzer_id=$4`,
    [opts.receiptId, opts.botToken.split(":")[0], opts.chatId, opts.benutzerId],
  )).rows[0];
  if (!receipt) { await sendMessage(opts.botToken, opts.chatId, "Photo not found in your inbox.", threadOpts(opts)); return; }
  await reply(opts, await processReceipt(opts.botToken, receipt));
}
function escapeHtml(s: string): string { return s.replace(/[&<>]/g, c => c === "&" ? "&amp;" : c === "<" ? "&lt;" : "&gt;"); }
function threadOpts(opts: { messageThreadId?: number }): { message_thread_id?: number } {
  return opts.messageThreadId ? { message_thread_id: opts.messageThreadId } : {};
}
