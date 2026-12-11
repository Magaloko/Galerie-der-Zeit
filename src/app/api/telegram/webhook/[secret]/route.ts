import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { query, withTransaction } from "@/lib/db";
import { leadAusKanalErstellen, leadKonvertierenZuCustomer } from "@/lib/db/leads";
import { notifyNewLead } from "@/lib/notifications/lead-notify";
import {
  customerTelegramVerknuepfen,
  customerByTelegramChatId,
} from "@/lib/db/customer-telegram";
import { adminTelegramVerknuepfen } from "@/lib/db/admin-telegram";
import { benutzerByTelegramChatId } from "@/lib/telegram/role-resolver";
import { getMarketingString } from "@/lib/db/marketing-strings";
import { isFeatureEnabled } from "@/lib/db/feature-flags";
import {
  sendMessage,
  sendPhoto,
  answerPreCheckoutQuery,
  answerCallbackQuery,
  setChatMenuButton,
  setMyCommands,
  type InlineKeyboardMarkup,
} from "@/lib/telegram/client";
import { buildAdminMainMenu } from "@/lib/telegram/admin-bot-menu";
import { buildCustomerMainMenu, commandsForRole, adminHelpText, linkedHelpText, publicHelpText } from "@/lib/telegram/bot-menu";
import { handleCustomerCommand } from "@/lib/telegram/customer-commands";
import { sendRichMessageWithFallback } from "@/lib/telegram/rich-messages";
import { handleSuccessfulPayment } from "@/lib/telegram/payment-handler";
import {
  webhookEventReserve,
  webhookEventMarkProcessed,
  webhookEventIstVerarbeitet,
  webhookEventRelease,
} from "@/lib/db/webhook-events";
import { getSiteUrl } from "@/lib/site-url";
import { systemEinstellungenLaden } from "@/lib/db/system-einstellungen";
import type { TelegramUpdate } from "@/lib/telegram/client";
import { validateTelegramPayment } from "@/lib/telegram/payment-validation";

import { groupEntryUrl, isPrivateCallback, parseInstagramStart, parseJournalStart, parseProductStart } from "@/lib/telegram/navigation";
import { extractInstagramShareUrl, extractInstagramUrl } from "@/lib/utils/instagram";
import { isDirectVideoCallbackData, isInstagramCallbackData } from "@/lib/telegram/instagram-intake";
import { isVipMember } from "@/lib/db/vip";
import { channelPostInput } from "@/lib/telegram/channel-import";
import { ingestChannelPost } from "@/lib/db/telegram-channel-import";
import { trackBotStart } from "@/lib/telegram/visit-tracking";

export const dynamic     = "force-dynamic";
export const maxDuration = 30;

interface KanalKonto {
  id:                   number;
  account_id:           string;
  username:             string | null;
  webhook_verify_token: string;
  access_token:         string | null;
}

/**
 * Telegram-Webhook-Endpoint.
 *
 * URL-Pattern: /api/telegram/webhook/[secret]
 * Validierung in zwei Stufen:
 *  1. Pfad-Secret muss in DB existieren
 *  2. Optional X-Telegram-Bot-Api-Secret-Token Header
 *
 * Update-Typen die wir behandeln:
 *  - pre_checkout_query / successful_payment → Payment-Pfad
 *  - callback_query (Inline-Button-Klicks) → callback-handler
 *  - message mit text → /command-Routing oder Lead-Erstellung
 *
 * Alle User-facing-Strings sind auf Russisch (Hauptzielsprache des Shops).
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ secret: string }> }
) {
  const { secret } = await params;

  const kanalRes = await query<KanalKonto>(
    `SELECT id, account_id, username, webhook_verify_token, access_token
     FROM sebo.kanal_konten
     WHERE kanal = 'telegram' AND webhook_verify_token = $1 AND aktiv = true
     LIMIT 1`,
    [secret]
  );
  const konto = kanalRes.rows[0];
  if (!konto) {
    return NextResponse.json({ error: "Unknown webhook" }, { status: 404 });
  }

  const headerToken = req.headers.get("x-telegram-bot-api-secret-token");
  // Wenn in der DB ein Verify-Token hinterlegt ist, muss der Header zwingend
  // übereinstimmen. Ein fehlender Header wird dabei als Mismatch gewertet.
  // timingSafeEqual verhindert zusätzlich einen Timing Side-Channel-Angriff.
  if (konto.webhook_verify_token) {
    if (!headerToken) {
      return NextResponse.json({ error: "Invalid secret token" }, { status: 401 });
    }
    const a = Buffer.from(headerToken,              "utf8");
    const b = Buffer.from(konto.webhook_verify_token, "utf8");
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return NextResponse.json({ error: "Invalid secret token" }, { status: 401 });
    }
  }

  let update: TelegramUpdate;
  try {
    update = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const siteBase = getSiteUrl();

  // Ignore public traffic before any linking, customer lookup, media or lead handling.
  // Channel posts are NEVER DMs/leads/admin-photo commands, even when disabled.
  if (update.channel_post || update.edited_channel_post) {
    const input = channelPostInput(update, konto.id);
    if (!input) return NextResponse.json({ ok: true });
    try {
      await ingestChannelPost(input);
      return NextResponse.json({ ok: true });
    } catch {
      // Do not log untrusted captions, Telegram file URLs or credentials.
      console.error('[tg channel-import] durable intake failed');
      return NextResponse.json({ error: 'channel-import-unavailable' }, { status: 503 });
    }
  }
  const incoming = update.message ?? update.edited_message;
  if (incoming && incoming.chat.type !== "private") {
    const url = incoming.chat.type === "group" || incoming.chat.type === "supergroup"
      ? groupEntryUrl(incoming.text ?? "", konto.username) : null;
    if (url && konto.access_token) {
      const orientation = /^\/(?:help|rules|commands)@/i.test(incoming.text ?? '')
        ? 'Galerie der Zeit · Help & Guidelines\n\nFeel free to discuss pieces and ask questions related to each post. Please keep the conversation respectful and free of spam. Do not post personal details, addresses, or payment information publicly.\n\nCatalog, curator inquiries, and orders are available in a private chat with our bot below.'
        : 'Open a private chat with our bot to browse the catalog and manage your orders.';
      await sendMessage(konto.access_token, incoming.chat.id, orientation, {
        ...threadOpts(incoming.message_thread_id),
        reply_markup: { inline_keyboard: [[{ text: "Open Bot", url }]] },
      }).catch(err => console.error("[tg group redirect]", err));
    }
    return NextResponse.json({ ok: true });
  }

  // ── Payments-Pfad ──────────────────────────────────────────────────────
  if (update.pre_checkout_query && konto.access_token) {
    const preCheckout = update.pre_checkout_query;
    try {
      const shipping = preCheckout.order_info?.shipping_address;
      const validation = await validateTelegramPayment({
        invoice_payload: preCheckout.invoice_payload,
        currency: preCheckout.currency,
        total_amount: preCheckout.total_amount,
        telegramUserId: preCheckout.from.id,
        shippingAddress: shipping ? {
          strasse: shipping.street_line1 + (shipping.street_line2 ? `, ${shipping.street_line2}` : ""),
          plz: shipping.post_code,
          ort: shipping.state ? `${shipping.city}, ${shipping.state}` : shipping.city,
          land: shipping.country_code,
        } : undefined,
      });
      await answerPreCheckoutQuery(
        konto.access_token,
        preCheckout.id,
        validation.ok,
        validation.ok ? undefined : validation.message,
      );
    } catch (err) {
      console.error("[tg pre_checkout] validation failed", err);
      await answerPreCheckoutQuery(
        konto.access_token,
        preCheckout.id,
        false,
        "Could not verify the order. Please try again.",
      ).catch(answerErr => console.error("[tg pre_checkout] reject failed", answerErr));
    }
    return NextResponse.json({ ok: true });
  }
  if (update.message?.successful_payment && konto.access_token) {
    const sp      = update.message.successful_payment;
    const eventId = `payment:${sp.telegram_payment_charge_id}`;

    // Idempotenz-Ledger ZUERST (vor Side-Effects). Bei DB-Ausfall fail-closed:
    // 503 → Telegram stellt das Update später erneut zu (Geld geht nicht verloren).
    let leaseToken: string | null;
    try {
      leaseToken = await webhookEventReserve("telegram", eventId, "successful_payment", sp);
    } catch (err) {
      console.error("[tg successful_payment] ledger unreachable — 503:", err);
      return NextResponse.json({ error: "ledger-unavailable" }, { status: 503 });
    }
    if (!leaseToken) {
      if (await webhookEventIstVerarbeitet("telegram", eventId)) {
        return NextResponse.json({ ok: true, duplicate: true });
      }
      return NextResponse.json({ error: "event-processing" }, { status: 503 });
    }

    let verarbeitet = false;
    try {
      verarbeitet = await handleSuccessfulPayment(sp, update.message.chat.id, konto.access_token);
    } catch (err) {
      console.error("[tg successful_payment]", err);
      verarbeitet = false;
    }

    if (verarbeitet) {
      await webhookEventMarkProcessed("telegram", eventId, leaseToken);
      return NextResponse.json({ ok: true });
    }
    // Transienter Fehler: Ledger bleibt 'processing' → kontrollierter Retry.
    return NextResponse.json({ error: "handler-failed" }, { status: 500 });
  }

  // ── Callback-Query (Inline-Button-Klick) ───────────────────────────────
  if (update.callback_query && konto.access_token) {
    await handleCallbackQuery(update.callback_query, konto.access_token, siteBase, update.callback_query.message?.message_thread_id)
      .catch(err => console.error("[tg callback_query]", err));
    return NextResponse.json({ ok: true });
  }

  const msg = update.message ?? update.edited_message;
  if (!msg) {
    return NextResponse.json({ ok: true });
  }
  const messageThreadId = msg.message_thread_id;
  const thread = threadOpts(messageThreadId);

  // ── Live Photo — Bot API 10.0. Für Produkt-Medien noch bewusst nur Guardrail.
  if (msg.live_photo && konto.access_token) {
    const livePhotoAdmin = await benutzerByTelegramChatId(msg.chat.id).catch(() => null);
    const text = livePhotoAdmin
      ? "Live Photo detected. Currently pieces can only be created from standard photos — please send a regular photo of this piece in a separate message."
      : "Thank you! If you have a question about a piece, please send us a text message and our curator will reply.";
    await sendMessage(konto.access_token, msg.chat.id, text, thread).catch(() => {});
    return NextResponse.json({ ok: true });
  }

  // ── Foto von einem Admin → Produkt-Draft erstellen (Sprint B 4.1) ────────
  // Muss VOR dem text-required-Check stehen, weil Foto-only-Messages keinen
  // text haben. Nur Admins dürfen Produkte anlegen.
  if (msg.photo && msg.photo.length > 0 && konto.access_token) {
    const fotoAdmin = await benutzerByTelegramChatId(msg.chat.id).catch(() => null);
    if (fotoAdmin) {
      // Instagram-Link in der Bildunterschrift oder Antwort auf Bot-Instagram-Nachricht
      // → Cover für Instagram-Archiv statt Produkt-Entwurf.
      const captionHasIg = !!(msg.caption && (extractInstagramUrl(msg.caption) || extractInstagramShareUrl(msg.caption)));
      const replyText = msg.reply_to_message?.from?.is_bot
        ? (msg.reply_to_message.text ?? msg.reply_to_message.caption ?? "")
        : "";
      const replyHasIg = !!(replyText && extractInstagramUrl(replyText));
      if (captionHasIg || (!msg.caption && replyHasIg)) {
        try {
          const { handleAdminInstagramIntake, handleAdminInstagramCoverReply } = await import("@/lib/telegram/instagram-intake");
          const handled = captionHasIg
            ? await handleAdminInstagramIntake({
                botToken: konto.access_token,
                chatId: msg.chat.id,
                siteBase,
                text: msg.caption ?? "",
                photos: msg.photo,
                messageThreadId,
              })
            : await handleAdminInstagramCoverReply({
                botToken: konto.access_token,
                chatId: msg.chat.id,
                siteBase,
                replyToText: replyText,
                photos: msg.photo,
                messageThreadId,
              });
          if (handled) return NextResponse.json({ ok: true });
        } catch (err) {
          console.error("[tg ig-photo-intake]", err);
          await sendMessage(konto.access_token, msg.chat.id, "Could not save Instagram post. Please try again.", thread).catch(() => {});
          return NextResponse.json({ ok: true });
        }
      }

      // Durable photo receipts own retries and deduplication, including after a crash.
      const { handleAdminFoto } = await import("@/lib/telegram/produkt-erstellung");
      try {
        await handleAdminFoto({
          botToken:     konto.access_token,
          chatId:       msg.chat.id,
          messageId:    msg.message_id,
          photos:       msg.photo,
          caption:      msg.caption ?? null,
          benutzerId:   fotoAdmin.id,
          mediaGroupId: msg.media_group_id ?? null,
          messageThreadId,
        });
      } catch (err) {
        console.error("[tg admin-foto]", err);
        return NextResponse.json({ error: "photo-handler-failed" }, { status: 500 });
      }
    } else {
      // Nicht-Admin schickt Foto → höfliche Antwort, kein Lead-Spam
      await sendMessage(konto.access_token, msg.chat.id,
        "Thank you for the photo! If you have a question about a piece, please send us a text message and our curator will reply.",
        thread,
      ).catch(() => {});
    }
    return NextResponse.json({ ok: true });
  }

  // ── Video von einem Admin → Instagram-Reel mit Video, Video-Reply oder Direkt-Kanal-Video ──
  if (msg.video && konto.access_token) {
    const videoAdmin = await benutzerByTelegramChatId(msg.chat.id).catch(() => null);
    if (videoAdmin) {
      const captionHasIg = !!(msg.caption && (extractInstagramUrl(msg.caption) || extractInstagramShareUrl(msg.caption)));
      const replyText = msg.reply_to_message?.from?.is_bot
        ? (msg.reply_to_message.text ?? msg.reply_to_message.caption ?? "")
        : "";
      const replyHasIg = !!(replyText && extractInstagramUrl(replyText));
      try {
        const {
          handleAdminInstagramIntake,
          handleAdminInstagramVideoReply,
          handleAdminDirectVideoPrompt,
        } = await import("@/lib/telegram/instagram-intake");

        if (captionHasIg) {
          const handled = await handleAdminInstagramIntake({
            botToken: konto.access_token,
            chatId: msg.chat.id,
            siteBase,
            text: msg.caption ?? "",
            video: msg.video,
            messageThreadId,
          });
          if (handled) return NextResponse.json({ ok: true });
        }

        if (!captionHasIg && replyHasIg) {
          const handled = await handleAdminInstagramVideoReply({
            botToken: konto.access_token,
            chatId: msg.chat.id,
            siteBase,
            replyToText: replyText,
            video: msg.video,
            messageThreadId,
          });
          if (handled) return NextResponse.json({ ok: true });
        }

        await handleAdminDirectVideoPrompt({
          botToken: konto.access_token,
          chatId: msg.chat.id,
          messageId: msg.message_id,
          caption: msg.caption ?? null,
          messageThreadId,
        });
      } catch (err) {
        console.error("[tg admin-video]", err);
        await sendMessage(konto.access_token, msg.chat.id, "Could not process video. Please try again.", thread).catch(() => {});
      }
    } else {
      await sendMessage(konto.access_token, msg.chat.id,
        "Thank you for the video! If you have a question about a piece, please send us a text message and our curator will reply.",
        thread,
      ).catch(() => {});
    }
    return NextResponse.json({ ok: true });
  }

  if (!msg.text && !msg.caption) {
    return NextResponse.json({ ok: true });
  }

  const text     = (msg.text ?? msg.caption ?? "").trim();
  const from     = msg.from;
  const chat     = msg.chat;
  const username = from?.username ?? null;

  // Shop/Schaufenster-Flag einmal laden (gecached) — steuert Menu-Labels &
  // Welcome-Copy. fail-open für reine Anzeige.
  const kaufenAktiv = await isFeatureEnabled("kaufen_aktiv").catch(() => true);

  if (/^\/(?:start|menu|help)(?:\s|$)/.test(text) && konto.access_token) {
    const admin = await benutzerByTelegramChatId(chat.id).catch(() => null);
    const customer = admin ? null : await customerByTelegramChatId(chat.id).catch(() => null);
    await setMyCommands(konto.access_token, commandsForRole(admin ? "admin" : customer ? "customer" : "guest"), { type: "chat", chat_id: chat.id })
      .catch(err => console.warn("[tg command menu]", err));
    await setChatMenuButton(konto.access_token, admin ? 'Admin' : kaufenAktiv ? 'Catalog' : 'Showcase', `${siteBase}${admin ? '/tg/admin' : '/tg'}`, chat.id)
      .catch(err => console.warn('[tg role menu button]', err));
  }

  // ── /start [<token>] ─────────────────────────────────────────────────────
  if (/^\/start(?:\s|$)/.test(text)) {
    const param = text.slice("/start".length).trim().split(/\s+/)[0];

    // Link tokens are measured after linking, so new admins are excluded and
    // customer visits use the verified, newly linked customer ID.
    const igStart = param ? parseInstagramStart(param) : null;
    const journalStart = param ? parseJournalStart(param) : null;
    if ((!param || param.length < 16) && !/^(item|ask)_/i.test(param) && !igStart && !journalStart) {
      await trackBotStart(update, konto.id);
    }

    // Journal Deep-Links: /start journal | zhurnal | j_<slug> | j_<uuid>
    if (journalStart) {
      if (konto.access_token) {
        let targetPath = "/tg/journal";
        let title = "Galerie der Zeit Journal — guides on European silver, gemstones, hallmarks & flea markets";
        if (journalStart.id || journalStart.slug) {
          const post = journalStart.id
            ? (await query<{ slug: string; titel: string }>(
                `SELECT slug, titel FROM sebo.journal_posts WHERE id = $1 AND veroeffentlicht = true AND veroeffentlicht_am <= now() LIMIT 1`,
                [journalStart.id],
              )).rows[0]
            : (await query<{ slug: string; titel: string }>(
                `SELECT slug, titel FROM sebo.journal_posts WHERE slug = $1 AND veroeffentlicht = true AND veroeffentlicht_am <= now() LIMIT 1`,
                [journalStart.slug],
              )).rows[0];
          if (post) {
            targetPath = `/tg/journal/${encodeURIComponent(post.slug)}`;
            title = post.titel;
          }
        }
        await sendMessage(
          konto.access_token,
          chat.id,
          `📖 <b>${escapeHtml(title)}</b>`,
          {
            parse_mode: "HTML",
            reply_markup: {
              inline_keyboard: [
                [{ text: "📖 Read in Mini App", web_app: { url: `${siteBase}${targetPath}` } }],
                [{ text: "📚 All Journal Articles", web_app: { url: `${siteBase}/tg/journal` } }],
              ],
            },
            ...thread,
          },
        ).catch(err => console.error("[tg journal start]", err));
      }
      await trackBotStart(update, konto.id);
      return NextResponse.json({ ok: true });
    }

    // Instagram-Bibliothek Deep-Links: /start instagram | reels | lenta | ig_<slug>
    if (igStart) {
      if (konto.access_token) {
        const { sendInstagramLibraryMessage } = await import("@/lib/telegram/instagram-intake");
        await sendInstagramLibraryMessage({
          botToken: konto.access_token,
          chatId: chat.id,
          siteBase,
          kategorieSlug: igStart.kategorie,
          typ: igStart.typ,
          messageThreadId,
        }).catch(err => console.error("[tg ig start]", err));
      }
      await trackBotStart(update, konto.id);
      return NextResponse.json({ ok: true });
    }

    // Product starts are distinct from one-time account linking tokens.
    if (/^(item|ask)_/i.test(param)) {
      const entry = parseProductStart(param);
      const product = entry ? (await query<{ name: string; slug: string }>(
        `SELECT name, slug FROM sebo.produkte WHERE id = $1 AND aktiv = true
         AND lagerbestand > 0 AND verkauft = false AND veroeffentlicht_am IS NOT NULL
         AND b2c_mode != 'hidden' LIMIT 1`, [entry.id],
      )).rows[0] : null;
      if (konto.access_token) {
        const url = product && entry ? entry.intent === "ask"
          ? `${siteBase}/tg/kontakt?${new URLSearchParams({ produkt: entry.id, slug: product.slug, name: product.name })}`
          : `${siteBase}/tg/produkt/${encodeURIComponent(product.slug)}` : null;
        await sendMessage(konto.access_token, chat.id, product ? product.name : "This piece is currently unavailable. Please explore our catalog.", {
          ...thread,
          reply_markup: url ? { inline_keyboard: [[{ text: entry?.intent === "ask" ? "✉ Inquire About Piece" : "Open Piece", web_app: { url } }]] } : buildPublicMainMenu(siteBase, kaufenAktiv),
        }).catch(err => console.error("[tg product start]", err));
      }
      await trackBotStart(update, konto.id);
      return NextResponse.json({ ok: true });
    }

    // a) Deep-Link mit Token → Customer- ODER Admin-Verknüpfung
    if (param && param.length >= 16) {
      // Erst Admin-Token probieren (admin-Tokens sind selten, Lookup billig)
      const admin = await adminTelegramVerknuepfen(param, chat.id, username);
      if (admin && konto.access_token) {
        await setMyCommands(konto.access_token, commandsForRole("admin"), { type: "chat", chat_id: chat.id }).catch(() => {});
        await setChatMenuButton(konto.access_token, "Admin", `${siteBase}/tg/admin`, chat.id)
          .catch(err => console.warn("[tg admin menu button]", err));
        await sendMessage(
          konto.access_token,
          chat.id,
          `✓ <b>Admin account linked</b>\n\n` +
          `Welcome, ${escapeHtml(admin.name ?? admin.email)}!\n\n` +
          `The Mini App is now in admin mode: inbox, order queue, ` +
          `and analytics. Tap “Admin” in the chat menu.`,
          {
            parse_mode: "HTML",
            reply_markup: buildAdminMainMenu(siteBase),
            ...thread,
          },
        ).catch(err => console.error("[tg send admin-verify]", err));
        return NextResponse.json({ ok: true });
      }

      // Sonst: Customer-Token
      const customer = await customerTelegramVerknuepfen(param, chat.id, username);
      await trackBotStart(update, konto.id);
      if (customer && konto.access_token) {
        await setMyCommands(konto.access_token, commandsForRole("customer"), { type: "chat", chat_id: chat.id }).catch(() => {});
        await sendMessage(
          konto.access_token,
          chat.id,
          `✓ <b>Account linked</b>\n\n` +
          `Your orders and saved pieces are now available in the menu. You can manage order notifications in “My Profile”.`,
          {
            parse_mode: "HTML",
            reply_markup: await linkedMenuForChat(siteBase, chat.id, kaufenAktiv),
            ...thread,
          },
        ).catch(err => console.error("[tg send verify]", err));
      } else if (konto.access_token) {
        await sendMessage(
          konto.access_token,
          chat.id,
          `This link has expired. Open your profile in Telegram or generate a new link on our website.`,
          {
            reply_markup: {
              inline_keyboard: [
                [{ text: "👤 My Profile", web_app: { url: `${siteBase}/tg/profil` } }],
                [{ text: "Profile on Website", url: `${siteBase}/kunde/profil` }],
              ],
            },
            ...thread,
          },
        ).catch(err => console.error("[tg send fail]", err));
      }
      return NextResponse.json({ ok: true });
    }

    // b) /start ohne Parameter → Welcome (mit Status-Hinweis falls schon linked)
    if (konto.access_token) {
      // Prüfe Admin VOR Customer (Admin gewinnt)
      const linkedAdmin    = await benutzerByTelegramChatId(chat.id).catch(() => null);
      const linkedCustomer = linkedAdmin
        ? null
        : await customerByTelegramChatId(chat.id).catch(() => null);

      let welcomeText: string;
      let menu;
      if (linkedAdmin) {
        await setChatMenuButton(konto.access_token, "Admin", `${siteBase}/tg/admin`, chat.id)
          .catch(err => console.warn("[tg admin menu button]", err));
        // Admin-Command-Liste (inkl. /task, /tasks) auch für bereits verknüpfte
        // Admins auffrischen — sonst zeigt das "/"-Menü den Stand der Verknüpfung.
        await setMyCommands(konto.access_token, commandsForRole("admin"), { type: "chat", chat_id: chat.id })
          .catch(err => console.warn("[tg admin commands]", err));
        welcomeText =
          `<b>✨ Galerie der Zeit · Admin</b>\n\n` +
          `Welcome, ${escapeHtml(linkedAdmin.name ?? linkedAdmin.email)}.\n` +
          `<i>Mini App is ready in admin mode.</i>\n\n` +
          `📸 <b>How to add a piece:</b> send a photo with a caption —\n` +
          `<b>Line 1</b> — title\n` +
          `<b>Line 2</b> — price <b>with currency</b> (e.g. <code>180 USD</code>)\n` +
          `<b>Remaining lines</b> — description.\n\n` +
          `A hidden draft is created first so you can review and publish in the editor.`;
        menu = buildAdminMainMenu(siteBase);
      } else if (linkedCustomer) {
        welcomeText =
          `<b>✨ Welcome back!</b>\n\n` +
          `Good to see you again, <b>${escapeHtml(linkedCustomer.vorname ?? linkedCustomer.email ?? "collector")}</b>.\n` +
          `Explore the catalog, browse new arrivals, or view your orders.`;
        menu = await linkedMenuForChat(siteBase, chat.id, kaufenAktiv);
      } else {
        welcomeText =
          `<b>✨ Galerie der Zeit</b>\n\n` +
          `Curated European vintage jewelry, watches, and antique objects — shipped worldwide from Vienna. ` +
          `Open “${kaufenAktiv ? "Catalog" : "Showcase"}” or browse our new arrivals.\n\n` +
          `Need help choosing? Tap “Ask Curator”.`;
        menu = buildPublicMainMenu(siteBase, kaufenAktiv);
      }

      const configured = await getMarketingString("telegram.welcome.image", "en", "").catch(() => "");
      const heroUrl = configured
        ? (configured.startsWith("http") ? configured : `${siteBase}${configured.startsWith("/") ? "" : "/"}${configured}`)
        : `${siteBase}/images/hero-stack-1.jpg`;
      const send = sendPhoto(konto.access_token, chat.id, heroUrl, {
        caption:      welcomeText,
        parse_mode:   "HTML",
        reply_markup: menu,
        ...thread,
      }).catch(async err => {
        // Fallback: wenn das Hero-Bild nicht erreichbar ist (z.B. URL down),
        // senden wir ohne Foto damit der User wenigstens das Menü kriegt.
        console.warn("[tg sendPhoto welcome failed, fallback text]", err);
        return sendMessage(konto.access_token!, chat.id, welcomeText, {
          parse_mode:   "HTML",
          reply_markup: menu,
          ...thread,
        });
      });
      await send.catch(err => console.error("[tg send welcome final]", err));
    }
    return NextResponse.json({ ok: true });
  }

  if ((text === "/journal" || text === "/zhurnal") && konto.access_token) {
    await sendMessage(
      konto.access_token,
      chat.id,
      `📖 <b>Galerie der Zeit Journal</b>\n\nGuides on authenticating silver and gemstones, European hallmarks, antique markets, and caring for vintage pieces.`,
      {
        parse_mode: "HTML",
        reply_markup: {
          inline_keyboard: [
            [{ text: "📖 Open Journal", web_app: { url: `${siteBase}/tg/journal` } }],
            [{ text: "✨ Pieces In Stock", web_app: { url: `${siteBase}/tg/dostupnye` } }],
          ],
        },
        ...thread,
      },
    ).catch(err => console.error("[tg journal cmd]", err));
    return NextResponse.json({ ok: true });
  }

  if (text === "/settings" && konto.access_token) {
    await sendMessage(konto.access_token, chat.id, "Notification Settings", {
      reply_markup: { inline_keyboard: [[{ text: "⚙ Settings", web_app: { url: `${siteBase}/tg/settings` } }]] }, ...thread,
    }).catch(err => console.error("[tg settings]", err));
    return NextResponse.json({ ok: true });
  }

  // ── /unlink ─────────────────────────────────────────────────────────────
  if (text === "/unlink") {
    const customer = await customerByTelegramChatId(chat.id);
    if (customer) {
      const { customerTelegramLoesen } = await import("@/lib/db/customer-telegram");
      await customerTelegramLoesen(customer.id);
      if (konto.access_token) {
        const botToken = konto.access_token;
        await benutzerByTelegramChatId(chat.id)
          .then(admin => setMyCommands(botToken, commandsForRole(admin ? "admin" : "guest"), { type: "chat", chat_id: chat.id }))
          .catch(err => console.warn("[tg unlink menu]", err));
        await sendMessage(
          konto.access_token,
          chat.id,
          `✓ Account unlinked. You will no longer receive notifications here.\n\n` +
          `You can reconnect anytime from your profile on our website.`,
          {
            reply_markup: {
              inline_keyboard: [[
                { text: "Open Website", url: siteBase },
              ]],
            },
            ...thread,
          },
        ).catch(err => console.error("[tg send unlink]", err));
      }
    } else if (konto.access_token) {
      await sendMessage(
        konto.access_token,
        chat.id,
        `No account is currently linked. Use /start to begin.`,
        thread,
      ).catch(err => console.error("[tg send unlink-empty]", err));
    }
    return NextResponse.json({ ok: true });
  }

  // ── /menu — Inline-Keyboard mit Hauptaktionen (auch für nicht-linked) ──
  if (text === "/menu") {
    if (konto.access_token) {
      const admin = await benutzerByTelegramChatId(chat.id).catch(() => null);
      const linked = admin ? null : await customerByTelegramChatId(chat.id).catch(() => null);
      await sendMessage(
        konto.access_token,
        chat.id,
        `<b>Menu</b>`,
        {
          parse_mode: "HTML",
          reply_markup: admin
            ? buildAdminMainMenu(siteBase)
            : linked
            ? await linkedMenuForChat(siteBase, chat.id, kaufenAktiv)
            : buildPublicMainMenu(siteBase, kaufenAktiv),
          ...thread,
        },
      ).catch(err => console.error("[tg send menu]", err));
    }
    return NextResponse.json({ ok: true });
  }

  // ── /shop — Mini-App-Launcher (web_app-Button öffnet im Telegram-WebView) ─
  if (text === "/shop" || text === "/магазин") {
    if (konto.access_token) {
      const shopText = kaufenAktiv
        ? `🛍 <b>Galerie der Zeit in Telegram</b>\n\n` +
          `<i>Browse the catalog right here — photos, details, and checkout in one place.</i>`
        : `🛍 <b>Showcase in Telegram</b>\n\n` +
          `<i>Explore the collection — inquire with our curator about any piece.</i>`;
      await sendMessage(
        konto.access_token,
        chat.id,
        shopText,
        {
          parse_mode: "HTML",
          ...thread,
          reply_markup: {
            inline_keyboard: [
              [{ text: kaufenAktiv ? "🛍 Open Catalog" : "🛍 Open Showcase", web_app: { url: `${siteBase}/tg` } }],
              [{ text: "Open in Browser", url: `${siteBase}/katalog` }],
            ],
          },
        },
      ).catch(err => console.error("[tg send shop]", err));
    }
    return NextResponse.json({ ok: true });
  }

  // ── /katalog — Web-Links ───────────────────────────────────────────────
  if (text === "/katalog" || text === "/каталог") {
    if (konto.access_token) {
      await sendMessage(
        konto.access_token,
        chat.id,
        `🛍 <b>Galerie der Zeit Catalog</b>\n\n` +
        `<i>Curated European vintage & antiques — new arrivals every week.</i>`,
        {
          parse_mode: "HTML",
          ...thread,
          reply_markup: {
            inline_keyboard: [
              [{ text: "🛍 Open in Telegram", web_app: { url: `${siteBase}/tg` } }],
              [{ text: "All Pieces",          url: `${siteBase}/katalog` }],
              [{ text: "Categories",          url: `${siteBase}/kategorien` }],
              [{ text: "Journal",             url: `${siteBase}/journal` }],
            ],
          },
        },
      ).catch(err => console.error("[tg send katalog]", err));
    }
    return NextResponse.json({ ok: true });
  }

  // ── /neu — neueste Stücke (mit web_app-Buttons direkt zum Produkt) ──────
  if (text === "/neu" || text === "/новинки" || text === "/new") {
    if (konto.access_token) {
      await sendNewArrivals(konto.access_token, chat.id, siteBase, kaufenAktiv, messageThreadId)
        .catch(err => console.error("[tg send neu]", err));
    }
    return NextResponse.json({ ok: true });
  }

  // ── /instagram | /reels | /lenta | /ig — Bibliothek oder Admin-Link-Intake ─
  const igCmdMatch = /^\/(instagram|reels|lenta|ig|лента|инстаграм)(?:@[a-z0-9_]+)?(?:\s+([\s\S]*))?$/i.exec(text);
  if (igCmdMatch) {
    if (konto.access_token) {
      const cmdName = igCmdMatch[1].toLowerCase();
      const hasIgUrl = !!(extractInstagramUrl(text) || extractInstagramShareUrl(text));
      if (hasIgUrl) {
        const igAdmin = await benutzerByTelegramChatId(chat.id).catch(() => null);
        if (igAdmin) {
          try {
            const { handleAdminInstagramIntake } = await import("@/lib/telegram/instagram-intake");
            const handled = await handleAdminInstagramIntake({
              botToken: konto.access_token,
              chatId: chat.id,
              siteBase,
              text,
              messageThreadId,
            });
            if (handled) return NextResponse.json({ ok: true });
          } catch (err) {
            console.error("[tg ig-cmd-intake]", err);
            await sendMessage(konto.access_token, chat.id, "Could not save Instagram link. Please try again.", thread).catch(() => {});
            return NextResponse.json({ ok: true });
          }
        }
      }
      const { sendInstagramLibraryMessage } = await import("@/lib/telegram/instagram-intake");
      await sendInstagramLibraryMessage({
        botToken: konto.access_token,
        chatId: chat.id,
        siteBase,
        typ: cmdName === "reels" ? "reel" : undefined,
        messageThreadId,
      }).catch(err => console.error("[tg send instagram]", err));
    }
    return NextResponse.json({ ok: true });
  }

  // ── /kontakt — public Kontaktdaten ──────────────────────────────────────
  if (text === "/kontakt" || text === "/contact" || text === "/контакт") {
    if (konto.access_token) {
      await sendContactMessage(konto.access_token, chat.id, messageThreadId)
        .catch(err => console.error("[tg send kontakt]", err));
    }
    return NextResponse.json({ ok: true });
  }

  // Private content discussion is isolated from customer lead routing.
  // Ignore edits: an edited message must not start a second AI request.
  if (update.message && !msg.photo && msg.from?.id === chat.id && konto.access_token &&
      (!text.startsWith("/") || /^\/content(?:_stop|_plan|_test|_status)?(?:@\w+)?(?:\s|$)/i.test(text))) {
    const contentAdmin = await benutzerByTelegramChatId(chat.id, { throwOnError: true });
    if (contentAdmin) {
      try {
        const { handleContentAgent } = await import("@/lib/telegram/content-agent");
        if (await handleContentAgent({ adminId: contentAdmin.id, chatId: chat.id,
          botToken: konto.access_token, messageId: msg.message_id, text })) {
          return NextResponse.json({ ok: true });
        }
      } catch {
        console.error("[tg content-agent] unavailable");
        return NextResponse.json({ error: "content-agent-unavailable" }, { status: 503 });
      }
    }
  }

  // ── Admin schickt Instagram-Link (Weg C: schneller Einzel-Intake) ──────
  if (update.message && !text.startsWith("/") && konto.access_token && (extractInstagramUrl(text) || extractInstagramShareUrl(text))) {
    const igAdmin = await benutzerByTelegramChatId(chat.id).catch(() => null);
    if (igAdmin) {
      try {
        const { handleAdminInstagramIntake } = await import("@/lib/telegram/instagram-intake");
        const handled = await handleAdminInstagramIntake({
          botToken: konto.access_token,
          chatId: chat.id,
          siteBase,
          text,
          messageThreadId,
        });
        if (handled) return NextResponse.json({ ok: true });
      } catch (err) {
        console.error("[tg ig-link-intake]", err);
        await sendMessage(konto.access_token, chat.id, "Could not save Instagram link. Please try again.", thread).catch(() => {});
        return NextResponse.json({ ok: true });
      }
    }
  }

  // ── Admin-Commands (/sales, /edit, /draft) — nur verknüpfte Admins ──────
  if (text.startsWith("/") && konto.access_token) {
    const cmdAdmin = await benutzerByTelegramChatId(chat.id).catch(() => null);
    if (cmdAdmin) {
      const { handleAdminCommand } = await import("@/lib/telegram/admin-commands");
      const handled = await handleAdminCommand(text, {
        botToken: konto.access_token,
        chatId:   chat.id,
        messageThreadId,
        benutzerId: cmdAdmin.id,
      });
      if (handled) return NextResponse.json({ ok: true });
    }
  }

  // ── /help — global, damit nicht verknüpfte Nutzer keine Lead-Duplikate erzeugen ──
  if ((text === "/help" || text === "/commands") && konto.access_token) {
    const admin = await benutzerByTelegramChatId(chat.id).catch(() => null);
    const customer = admin ? null : await customerByTelegramChatId(chat.id).catch(() => null);
    const helpText = admin
      ? adminHelpText(siteBase)
      : customer
        ? linkedHelpText(siteBase)
        : publicHelpText();
    await sendMessage(konto.access_token, chat.id, helpText, {
      parse_mode: "HTML",
      reply_markup: admin
        ? buildAdminMainMenu(siteBase)
        : customer
        ? await linkedMenuForChat(siteBase, chat.id, kaufenAktiv)
        : buildPublicMainMenu(siteBase, kaufenAktiv),
      ...thread,
    })
      .catch(err => console.error("[tg send help]", err));
    return NextResponse.json({ ok: true });
  }

  // Slash commands never enter the curator's inbox.
  const linkedCustomer = await customerByTelegramChatId(chat.id);
  if (text.startsWith("/") && konto.access_token) {
    if (linkedCustomer && await handleCustomerCommand(text, {
      botToken: konto.access_token,
      chatId:   chat.id,
      messageThreadId,
      customer: linkedCustomer,
    })) {
      return NextResponse.json({ ok: true });
    }

    const admin = await benutzerByTelegramChatId(chat.id).catch(() => null);
    const needsProfile = !admin && !linkedCustomer &&
      /^\/(?:orders|bestellungen|status|order|wishlist|favoriten|избранное)(?:\s|$)/i.test(text);
    const guidance = admin
      ? "Unknown admin command. Use /help to see all commands."
      : needsProfile
        ? "Please create a profile or link an existing account first."
        : "Command not recognized. Choose an option from the menu or open help.";
    await sendMessage(konto.access_token, chat.id, guidance, {
      reply_markup: { inline_keyboard: [
        ...(needsProfile ? [[{ text: "👤 My Profile", web_app: { url: `${siteBase}/tg/profil` } }]] : []),
        [{ text: "☰ Main Menu", callback_data: "menu" }, { text: "❓ Help", callback_data: "help" }],
      ] },
      ...thread,
    }).catch(err => console.error("[tg unknown command]", err));
    return NextResponse.json({ ok: true });
  }

  if (!text || text.startsWith("/")) return NextResponse.json({ ok: true });

  // Text from guests and linked customers uses the same durable inbox path.
  const handle = username ? `@${username}` : `tg:${chat.id}`;
  const name = (linkedCustomer
    ? [linkedCustomer.vorname, linkedCustomer.nachname]
    : [from?.first_name, from?.last_name]).filter(Boolean).join(" ") || handle;

  const outcome = await nachrichtAlsLead({
    kontoId:    konto.id,
    chatId:     chat.id,
    messageId:  msg.message_id,
    text,
    rawPayload: update,
    handle,
    name,
    email: linkedCustomer?.email,
    customerId: linkedCustomer?.id,
  });

  if (outcome !== "duplicate" && konto.access_token) {
    const acknowledgment = outcome === "saved"
      ? "✓ Message received. Our curator will reply to you in this chat."
      : "Could not save your message. Please try sending it again.";
    await sendMessage(
      konto.access_token,
      chat.id,
      acknowledgment,
      {
        reply_markup: { inline_keyboard: [[{ text: "☰ Main Menu", callback_data: "menu" }]] },
        ...thread,
      },
    ).catch(err => console.error("[tg ack lead]", err));
  }

  return NextResponse.json({ ok: true });
}

/**
 * Commit the lead and its first message together. A replay of the same
 * Telegram message returns the existing lead without another confirmation.
 */
async function nachrichtAlsLead(opts: {
  kontoId:     number;
  chatId:      number;
  messageId:   number;
  text:        string;
  rawPayload:  unknown;
  handle:      string;
  name:        string;
  email?:      string | null;
  customerId?: string | null;
}): Promise<"saved" | "duplicate" | "failed"> {
  const vorschau = opts.text.slice(0, 240);
  try {
    const { id: leadId, created } = await withTransaction(client => leadAusKanalErstellen({
      quelle:         "telegram",
      kanal_konto_id: opts.kontoId,
      externe_id:     `tg:${opts.chatId}:${opts.messageId}`,
      kontakt_handle: opts.handle,
      kontakt_name:   opts.name,
      kontakt_email:  opts.email ?? undefined,
      text:           opts.text,
      vorschau,
      raw_payload:    opts.rawPayload,
    }, client));
    if (created) {
      if (opts.customerId) await leadKonvertierenZuCustomer(leadId, opts.customerId).catch(() => {});
      notifyNewLead({
        id:             leadId,
        quelle:         "telegram",
        kontakt_name:   opts.name,
        kontakt_email:  opts.email ?? null,
        kontakt_handle: opts.handle,
        betreff:        null,
        vorschau,
        produkt_id:     null,
      }).catch(err => console.error("[notify]", err));
    }
    return created ? "saved" : "duplicate";
  } catch (err) {
    console.error("[telegram-webhook nachrichtAlsLead]", err);
    return "failed";
  }
}

async function sendNewArrivals(botToken: string, chatId: number, siteBase: string, kaufenAktiv: boolean, messageThreadId?: number) {
  const { neuheitenLaden, neuheitenRichMessage } = await import("@/lib/telegram/neuheiten");
  const items = await neuheitenLaden(6);
  await sendRichMessageWithFallback(
    botToken, chatId, neuheitenRichMessage(items, siteBase, kaufenAktiv), threadOpts(messageThreadId),
  );
}

async function sendContactMessage(botToken: string, chatId: number, messageThreadId?: number): Promise<void> {
  const settings = await systemEinstellungenLaden();
  const email = settings.firma_email.trim() || "bonjour@galeriederzeit.com";
  await sendMessage(
    botToken,
    chatId,
    `<b>Contact Us</b>\n\n` +
    `Vienna, Austria · Worldwide Shipping\n` +
    `${escapeHtml(email)}\n\n` +
    `Or write directly here — we will forward your message to our curator.`,
    { parse_mode: "HTML", ...threadOpts(messageThreadId) },
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * Callback-Query-Handler — verarbeitet Inline-Button-Klicks.
 *
 * Convention: callback_data = "action:param" (max 64 bytes Telegram-Limit).
 *
 * Aktuell unterstützte Aktionen:
 *  - "orders"   → simuliert /orders
 *  - "report"   → allgemeiner Admin-Bericht
 *  - "drafts"   → Admin-Entwürfe
 *  - "menu"     → zeigt Hauptmenü erneut
 *  - "help"     → zeigt Help
 *  - "tasks"    → offene Aufgaben
 *  - "tk:<d|s|p>:<uuid>" → Aufgabe abschließen / starten / Priorität
 *  - "contact"  → zeigt Kontaktinfos
 *
 * Wir antworten IMMER auf den callback_query damit der „Lade-Spinner" auf
 * dem Button verschwindet (10s Frist von Telegram, sonst Hänger-UI).
 * ────────────────────────────────────────────────────────────────────────── */
async function handleCallbackQuery(
  cq: NonNullable<TelegramUpdate["callback_query"]>,
  botToken: string,
  siteBase: string,
  messageThreadId?: number,
): Promise<void> {
  const chatId = cq.message?.chat.id;
  const data   = cq.data ?? "";
  const thread = threadOpts(messageThreadId);

  // Immer zuerst ACKnowledgen, sonst spinnt Telegram
  await answerCallbackQuery(botToken, cq.id).catch(() => {});

  if (!chatId || !isPrivateCallback(cq)) return;

  if (data.startsWith('tgphoto:')) {
    const receiptId = data.slice('tgphoto:'.length);
    const admin = await benutzerByTelegramChatId(chatId).catch(() => null);
    if (!admin || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(receiptId)) return;
    try {
      const { retryAdminFoto } = await import('@/lib/telegram/produkt-erstellung');
      await retryAdminFoto({ botToken, chatId, benutzerId: admin.id, receiptId, messageThreadId });
    } catch (err) {
      console.error('[tg photo retry]', err);
      await sendMessage(botToken, chatId, 'Could not retry upload. Please try again.', thread).catch(() => {});
    }
    return;
  }

  // ── igadd — Admin-Button «➕ Добавить рилс» ───────────────────────────────
  if (data === "igadd") {
    const admin = await benutzerByTelegramChatId(chatId).catch(() => null);
    if (!admin) {
      await sendMessage(botToken, chatId, "Only administrators can add posts.", thread).catch(() => {});
      return;
    }
    try {
      const { sendAdminInstagramAddPrompt } = await import("@/lib/telegram/instagram-intake");
      await sendAdminInstagramAddPrompt({ botToken, chatId, siteBase, messageThreadId });
    } catch (err) {
      console.error("[cb igadd]", err);
    }
    return;
  }

  // ── igvid:* — Spontanes Admin-Video direkt in den Telegram-Kanal veröffentlichen ──
  if (isDirectVideoCallbackData(data)) {
    const admin = await benutzerByTelegramChatId(chatId).catch(() => null);
    if (!admin) {
      await sendMessage(botToken, chatId, "Only administrators can publish videos to the channel.", thread).catch(() => {});
      return;
    }
    if (!cq.message?.message_id) return;
    try {
      const { handleDirectVideoCallback } = await import("@/lib/telegram/instagram-intake");
      await handleDirectVideoCallback({
        botToken,
        chatId,
        messageId: cq.message.message_id,
        data,
        replyToVideoFileId: cq.message.reply_to_message?.video?.file_id ?? null,
        replyToCaption: cq.message.reply_to_message?.caption ?? null,
        messageThreadId,
      });
    } catch (err) {
      console.error("[cb igvid]", err);
      await sendMessage(botToken, chatId, "Failed to publish video to the channel.", thread).catch(() => {});
    }
    return;
  }

  // ── ig*:<postId> — Instagram-Archiv Admin-Aktionen (Kategorie/Sichtbar/Kanal/Löschen) ──
  if (isInstagramCallbackData(data)) {
    const admin = await benutzerByTelegramChatId(chatId).catch(() => null);
    if (!admin) {
      await sendMessage(botToken, chatId, "Only administrators can edit the Instagram feed.", thread).catch(() => {});
      return;
    }
    if (!cq.message?.message_id) return;
    try {
      const { handleInstagramCallback } = await import("@/lib/telegram/instagram-intake");
      await handleInstagramCallback({
        botToken,
        chatId,
        messageId: cq.message.message_id,
        siteBase,
        data,
        messageThreadId,
      });
    } catch (err) {
      console.error("[cb ig]", err);
      await sendMessage(botToken, chatId, "Failed to update Instagram post.", thread).catch(() => {});
    }
    return;
  }

  // ── delprod:<id> — Draft-Produkt löschen (nur Admin) ──────────────────────
  if (data.startsWith("delprod:")) {
    const produktId = data.slice("delprod:".length);
    const admin = await benutzerByTelegramChatId(chatId).catch(() => null);
    if (!admin) {
      await sendMessage(botToken, chatId, "Only administrators can delete pieces.", thread).catch(() => {});
      return;
    }
    try {
      const { produktLoeschen } = await import("@/lib/db/produkte");
      const ok = await produktLoeschen(produktId);
      await sendMessage(botToken, chatId,
        ok ? "🗑 Draft deleted." : "Not found — it may have already been deleted.",
        thread,
      ).catch(() => {});
    } catch (err) {
      console.error("[cb delprod]", err);
      await sendMessage(botToken, chatId, "Failed to delete draft.", thread).catch(() => {});
    }
    return;
  }

  if (data === "menu") {
    const [admin, kaufenAktiv] = await Promise.all([
      benutzerByTelegramChatId(chatId).catch(() => null),
      isFeatureEnabled("kaufen_aktiv").catch(() => true),
    ]);
    const linked = admin ? null : await customerByTelegramChatId(chatId).catch(() => null);
    await sendMessage(botToken, chatId, `<b>Menu</b>`, {
      parse_mode:   "HTML",
      ...thread,
      reply_markup: admin
        ? buildAdminMainMenu(siteBase)
        : linked
        ? await linkedMenuForChat(siteBase, chatId, kaufenAktiv)
        : buildPublicMainMenu(siteBase, kaufenAktiv),
    }).catch(err => console.error("[cb menu]", err));
    return;
  }

  if (data === "help") {
    const admin = await benutzerByTelegramChatId(chatId).catch(() => null);
    const linked = admin ? null : await customerByTelegramChatId(chatId).catch(() => null);
    const text = admin
      ? adminHelpText(siteBase)
      : linked
        ? linkedHelpText(siteBase)
        : publicHelpText();
    const kaufenAktiv = await isFeatureEnabled("kaufen_aktiv").catch(() => true);
    await sendMessage(botToken, chatId, text, {
      parse_mode: "HTML",
      ...thread,
      reply_markup: admin
        ? buildAdminMainMenu(siteBase)
        : linked
        ? await linkedMenuForChat(siteBase, chatId, kaufenAktiv)
        : buildPublicMainMenu(siteBase, kaufenAktiv),
    })
      .catch(err => console.error("[cb help]", err));
    return;
  }

  if (data === "report" || data === "drafts") {
    const admin = await benutzerByTelegramChatId(chatId).catch(() => null);
    if (!admin) {
      await sendMessage(botToken, chatId, "Only administrators can open this section.", thread).catch(() => {});
      return;
    }
    const { handleAdminCommand } = await import("@/lib/telegram/admin-commands");
    await handleAdminCommand(data === "report" ? "/report" : "/draft", {
      botToken,
      chatId,
      messageThreadId,
    }).catch(err => console.error(`[cb ${data}]`, err));
    return;
  }

  // ── Aufgaben: Liste (tasks) und Button-Aktionen (tk:…) — nur Admin ───────
  if (data === "tasks" || data.startsWith("tk:")) {
    const admin = await benutzerByTelegramChatId(chatId).catch(() => null);
    if (!admin) {
      await sendMessage(botToken, chatId, "Only administrators can manage tasks.", thread).catch(() => {});
      return;
    }
    const { parseTaskCallback, handleTaskCallback, sendTaskList } = await import("@/lib/telegram/task-commands");
    const action = data === "tasks" ? null : parseTaskCallback(data);
    if (!action) {
      await sendTaskList({ botToken, chatId, messageThreadId }).catch(err => console.error("[cb tasks]", err));
      return;
    }
    await handleTaskCallback({
      botToken,
      chatId,
      adminId: admin.id,
      action: action.action,
      taskId: action.taskId,
      messageThreadId,
      messageId: cq.message && "message_id" in cq.message ? cq.message.message_id : undefined,
    }).catch(err => console.error("[cb task action]", err));
    return;
  }

  if (data === "contact") {
    await sendContactMessage(botToken, chatId, messageThreadId)
      .catch(err => console.error("[cb contact]", err));
    return;
  }

  if (data === "neu") {
    const kaufenAktiv = await isFeatureEnabled("kaufen_aktiv").catch(() => true);
    await sendNewArrivals(botToken, chatId, siteBase, kaufenAktiv, messageThreadId)
      .catch(err => console.error("[cb neu]", err));
    return;
  }

  if (data === "orders") {
    const customer = await customerByTelegramChatId(chatId).catch(() => null);
    if (!customer) {
      await sendMessage(botToken, chatId,
        "Open your profile to create one or link an existing account.",
        { reply_markup: { inline_keyboard: [[{ text: "👤 My Profile", web_app: { url: `${siteBase}/tg/profil` } }]] }, ...thread },
      ).catch(() => {});
      return;
    }
    await handleCustomerCommand("/orders", { botToken, chatId, messageThreadId, customer })
      .catch(err => console.error("[cb orders]", err));
    return;
  }

  // Unbekannter callback — silent ignore (ACK schon gesendet)
}

/* ──────────────────────────────────────────────────────────────────────────
 * Inline-Keyboard-Builder
 * ────────────────────────────────────────────────────────────────────────── */

function buildPublicMainMenu(siteBase: string, kaufenAktiv = true): InlineKeyboardMarkup {
  return buildCustomerMainMenu(siteBase, { kaufenAktiv });
}

async function linkedMenuForChat(siteBase: string, chatId: number, kaufenAktiv = true): Promise<InlineKeyboardMarkup> {
  const customer = await customerByTelegramChatId(chatId).catch(() => null);
  const vip = customer ? await isVipMember(customer.id).catch(() => false) : false;
  return buildCustomerMainMenu(siteBase, { linked: !!customer, vip, kaufenAktiv });
}

/** Minimaler HTML-Escape für sendMessage parse_mode="HTML" */
function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, c =>
    c === "&" ? "&amp;" :
    c === "<" ? "&lt;"  :
    c === ">" ? "&gt;"  :
                "&quot;"
  );
}

function threadOpts(messageThreadId?: number): { message_thread_id?: number } {
  return messageThreadId ? { message_thread_id: messageThreadId } : {};
}
