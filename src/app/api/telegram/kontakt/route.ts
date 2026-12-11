import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  verifyInitData,
  loadBotTokenForAuth,
} from "@/lib/telegram/webapp-auth";
import { getWebAppSession } from "@/lib/telegram/webapp-session";
import { customerById } from "@/lib/db/customers";
import { storeContactLead } from "@/lib/db/lead-photos";
import { ContactPhotoError, normalizeContactPhotos, readContactBody } from "@/lib/contact/photos";
import { notifyNewLead } from "@/lib/notifications/lead-notify";
import { query } from "@/lib/db";
import { rateLimitAsync, getClientIp, tooManyRequestsResponse } from "@/lib/utils/rate-limit";

export const dynamic     = "force-dynamic";
export const maxDuration = 60;
export const runtime = "nodejs";

const Schema = z.object({
  initData:   z.string().min(20),
  text:       z.string().min(1).max(2000),
  produkt_id: z.string().uuid().optional(),
  betreff:    z.string().max(200).optional(),
  request_id: z.string().uuid().optional(),
});

/* ──────────────────────────────────────────────────────────────────────────
 * POST /api/telegram/kontakt
 *
 * Mini-App-Nutzer schickt eine Nachricht an die Galerie. Erzeugt einen
 * Lead in sebo.leads (gleiche Inbox wie web-Kontaktformular + Telegram-Bot-
 * DMs) und löst notifyNewLead aus (Email + Telegram-Notification an Admin).
 *
 * Kontext-Anreicherung:
 *  - Wenn linked Customer-Session existiert → kontakt_email + name aus DB
 *  - Sonst → Telegram-User-Daten als Fallback (kontakt_email bleibt null,
 *    Admin kann nur per Telegram-Username antworten)
 *  - Wenn produkt_id mitgegeben → Lead wird produkt-spezifisch markiert
 *    (Admin sieht „Frage zu LOT 042" im Inbox-Filter)
 *
 * Rate-Limit: 5/30min/chat_id (spam-Schutz, unabhängig von IP da
 * Telegram-WebView mehrere User auf gleicher IP haben kann).
 * ────────────────────────────────────────────────────────────────────────── */
export async function POST(req: NextRequest) {
  // IP-Rate-Limit als zusätzliche Verteidigung
  const ip = getClientIp(req);
  const rl = await rateLimitAsync(`tg-kontakt:${ip}`, 5, 30 * 60 * 1000);
  if (!rl.erlaubt) return tooManyRequestsResponse(rl);

  const multipart = (req.headers.get("Content-Type") ?? "").toLowerCase().startsWith("multipart/form-data");
  const botToken = await loadBotTokenForAuth();
  if (!botToken) return NextResponse.json({ error: "Bot is not configured" }, { status: 503 });
  const initDataHeader = req.headers.get("X-Telegram-Init-Data") ?? "";
  let valid = multipart ? verifyInitData(initDataHeader, botToken) : null;
  const unauthorized = () => NextResponse.json({ error: "Invalid signature. Please reopen the Mini App." }, { status: 401 });
  // Authenticate multipart uploads before accessing their potentially large body.
  if (multipart && !valid) return unauthorized();
  let body: Awaited<ReturnType<typeof readContactBody>>;
  try { body = await readContactBody(req); }
  catch (error) {
    return NextResponse.json({ error: error instanceof ContactPhotoError ? error.message : "Could not read message." }, { status: error instanceof ContactPhotoError ? error.status : 400 });
  }
  const parsed = Schema.safeParse({ ...body.payload, ...(multipart ? { initData: initDataHeader } : {}) });
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation", details: parsed.error.flatten() },
      { status: 422 },
    );
  }
  if (!body.files.length && parsed.data.text.length < 2) return NextResponse.json({ error: "Message is too short." }, { status: 422 });

  // ── initData verifizieren ────────────────────────────────────────────────
  if (!multipart) valid = verifyInitData(parsed.data.initData, botToken);
  if (!valid) return unauthorized();

  // ── Per-chat_id Rate-Limit ───────────────────────────────────────────────
  const rlChat = await rateLimitAsync(`tg-kontakt:chat:${valid.user.id}`, 5, 30 * 60 * 1000);
  if (!rlChat.erlaubt) return tooManyRequestsResponse(rlChat);

  let photos: Buffer[];
  try { photos = await normalizeContactPhotos(body.files); }
  catch (error) {
    return NextResponse.json({ error: error instanceof ContactPhotoError ? error.message : "Could not process photos." }, { status: error instanceof ContactPhotoError ? error.status : 422 });
  }

  // ── Kontakt-Daten anreichern (linked customer vs nur Telegram) ───────────
  const session  = await getWebAppSession();
  const customer = session?.customerId
    ? await customerById(session.customerId).catch(() => null)
    : null;

  const kontaktHandle = valid.user.username
    ? `@${valid.user.username}`
    : `tg:${valid.user.id}`;
  const kontaktName = customer
    ? [customer.vorname, customer.nachname].filter(Boolean).join(" ") || customer.email || kontaktHandle
    : [valid.user.first_name, valid.user.last_name].filter(Boolean).join(" ") || kontaktHandle;
  const kontaktEmail = customer?.email ?? null;

  // ── Optional: Telegram-Bot-Kanal-Konto holen für lead.kanal_konto_id ────
  const kanal = await query<{ id: number }>(
    `SELECT id FROM sebo.kanal_konten
     WHERE kanal = 'telegram' AND aktiv = true ORDER BY id DESC LIMIT 1`,
  );
  const kanalKontoId = kanal.rows[0]?.id ?? null;

  // ── Produkt-Info als Betreff-Anreicherung ────────────────────────────────
  let betreff = parsed.data.betreff ?? "Message from Mini App";
  if (parsed.data.produkt_id) {
    const p = await query<{ name: string }>(
      `SELECT name FROM sebo.produkte WHERE id = $1 LIMIT 1`,
      [parsed.data.produkt_id],
    );
    if (p.rows[0]) betreff = `Piece inquiry · ${p.rows[0].name}`;
  }

  // ── Lead erstellen (idempotent via externe_id) ───────────────────────────
  // externe_id: tg-miniapp:<chat_id>:<timestamp> — eindeutig pro Sendung
  const externeId = `tg-miniapp:${valid.user.id}:${parsed.data.request_id ?? Date.now()}`;

  try {
    const { id: leadId, created } = await storeContactLead({
      quelle:         "telegram",
      kanal_konto_id: kanalKontoId ?? undefined,
      externe_id:     externeId,
      kontakt_handle: kontaktHandle,
      kontakt_name:   kontaktName,
      kontakt_email:  kontaktEmail ?? undefined,
      betreff,
      vorschau:       parsed.data.text.slice(0, 240),
      text:           parsed.data.text,
      produkt_id:     parsed.data.produkt_id ?? undefined,
      raw_payload: {
        source:        "telegram-miniapp",
        telegram_user: valid.user,
        customer_id:   customer?.id ?? null,
      },
    }, photos);

    if (created) {
      notifyNewLead({
        id:             leadId,
        quelle:         "telegram",
        kontakt_name:   kontaktName,
        kontakt_email:  kontaktEmail,
        kontakt_handle: kontaktHandle,
        betreff,
        vorschau:       parsed.data.text.slice(0, 240),
        produkt_id:     parsed.data.produkt_id ?? null,
      }).catch(err => console.error("[notifyNewLead]", err));
    }

    return NextResponse.json({ ok: true, lead_id: leadId });
  } catch (err) {
    console.error("[/api/telegram/kontakt]", err);
    return NextResponse.json(
      { error: "Could not send message. Please try again." },
      { status: 500 },
    );
  }
}
