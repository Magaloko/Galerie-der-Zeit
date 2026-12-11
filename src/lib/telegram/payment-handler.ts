import { query } from "@/lib/db";
import {
  telegramCheckoutZahlungFinalisieren,
  telegramPaymentManuellAbgleichen,
} from "@/lib/db/telegram-checkout";
import { sendMessage } from "@/lib/telegram/client";
import { orderDetailButton } from "@/lib/telegram/rich-messages";
import { getSiteUrl } from "@/lib/site-url";
import { orderPaidFinalisierungAnstossen } from "@/lib/payment/paid-effects";
import type { TelegramSuccessfulPayment } from "@/lib/telegram/client";
import { systemEinstellungenLaden } from "@/lib/db/system-einstellungen";
import { validateTelegramPayment } from "@/lib/telegram/payment-validation";

/* ──────────────────────────────────────────────────────────────────────────
 * handleSuccessfulPayment
 *
 * Wird vom Webhook gerufen sobald Telegram successful_payment liefert.
 * payload (max 128 bytes, beim sendInvoice gesetzt) enthält:
 *   { cid:        customerId,
 *     items:      [[produkt_id, menge], ...],
 *     ts:         timestamp }
 *
 * Neue Session-Payloads werden ausschließlich über die vor pre_checkout
 * vorbereitete Order atomar finalisiert. Legacy- oder unverlinkte Payloads
 * gehen fail-closed in die manuelle Reconciliation.
 *
 * Resilient: wenn payload kaputt ist, loggt + sendet Hinweis-Message statt
 * crash. Telegram-Side: Geld ist bereits gezogen, Refund manuell nötig.
 * ────────────────────────────────────────────────────────────────────────── */

/**
 * @returns true  = final verarbeitet (Order erstellt ODER nicht-behebbarer Fall
 *                  wie kaputter Payload / fehlender Customer) → Ledger als
 *                  'processed' markieren, kein Retry.
 *          false = transienter Fehler (Order-Erstellung schlug fehl) → Ledger
 *                  NICHT als processed markieren, Telegram-Retry erwünscht.
 */
export async function handleSuccessfulPayment(
  payment: TelegramSuccessfulPayment,
  chatId:  number,
  botToken: string,
): Promise<boolean> {
  const validation = await validateTelegramPayment({
    invoice_payload: payment.invoice_payload,
    currency: payment.currency,
    total_amount: payment.total_amount,
    telegramUserId: chatId,
    allowRetryableSession: true,
    telegramPaymentChargeId: payment.telegram_payment_charge_id,
    providerPaymentChargeId: payment.provider_payment_charge_id,
  });
  if (!validation.ok) {
    console.error("[payment-handler] payment validation failed", validation.code);
    await paymentZurManuellenPruefung({
      source: "telegram_validation_failed",
      payment,
      chatId,
      payload: { invoice_payload: payment.invoice_payload, validation_code: validation.code },
    });
    const settings = await systemEinstellungenLaden();
    const email = settings.firma_email.trim() || "bonjour@galeriederzeit.com";
    await sendMessage(botToken, chatId,
      `Payment received (${payment.telegram_payment_charge_id}), but the order details changed. ` +
      `We will review your payment manually. Please contact us: ${email}`,
    ).catch(() => {});
    return true;
  }

  const payload = validation.payload;

  if ("sid" in payload) {
    return await handleSessionSuccessfulPayment(payload.sid, payment, chatId, botToken);
  }

  console.error("[payment-handler] legacy successful_payment requires manual reconciliation");
  await paymentZurManuellenPruefung({
    source: "telegram_legacy",
    customerId: payload.cid,
    payment,
    chatId,
    payload: { invoice_payload: payment.invoice_payload, items: payload.items },
  });
  const settings = await systemEinstellungenLaden();
  const email = settings.firma_email.trim() || "bonjour@galeriederzeit.com";
  await sendMessage(botToken, chatId,
    `⚠ Payment received (${payment.telegram_payment_charge_id}), but this older invoice ` +
    `could not be automatically linked to an order. We will review your payment manually. ` +
    `Please contact us: ${email}`,
  ).catch(() => {});
  return true;
}

async function paymentZurManuellenPruefung(input: {
  source: string;
  customerId?: string | null;
  payment: TelegramSuccessfulPayment;
  chatId: number;
  payload: Record<string, unknown>;
  session?: { id: string; claimToken: string };
}): Promise<void> {
  await telegramPaymentManuellAbgleichen({
    source: input.source,
    customerId: input.customerId,
    telegramChatId: input.chatId,
    telegramPaymentChargeId: input.payment.telegram_payment_charge_id,
    providerPaymentChargeId: input.payment.provider_payment_charge_id,
    amountMinor: input.payment.total_amount,
    currency: input.payment.currency,
    payload: input.payload,
    session: input.session,
  });
}

async function handleSessionSuccessfulPayment(
  sessionId: string,
  payment: TelegramSuccessfulPayment,
  chatId: number,
  botToken: string,
): Promise<boolean> {
  type CheckoutSession = {
    id: string; customer_id: string; telegram_chat_id: string | number; status: string;
    currency: string; total_cents: number;
    order_id: string | null;
    claim_token: string;
  };
  let claimedSessions: CheckoutSession[];
  try {
    const sessionRes = await query<CheckoutSession>(
      `UPDATE sebo.telegram_checkout_sessions
       SET status = 'processing', telegram_payment_charge_id = $1,
           provider_payment_charge_id = $2, claim_token = gen_random_uuid(), aktualisiert_am = now()
       WHERE id = $3
         AND NOT EXISTS (
           SELECT 1 FROM sebo.orders o
           WHERE o.stripe_payment_intent = $2
             AND o.customer_id = sebo.telegram_checkout_sessions.customer_id
         )
         AND (
           status = 'pending'
           OR (
             status = 'failed'
             AND (telegram_payment_charge_id IS NULL OR telegram_payment_charge_id = $1)
             AND (provider_payment_charge_id IS NULL OR provider_payment_charge_id = $2)
           )
           OR (
             status = 'processing'
             AND aktualisiert_am < now() - interval '5 minutes'
             AND telegram_payment_charge_id = $1
             AND provider_payment_charge_id = $2
           )
         )
       RETURNING id, customer_id, telegram_chat_id, status, currency, total_cents, order_input, order_id, claim_token`,
      [payment.telegram_payment_charge_id, payment.provider_payment_charge_id, sessionId],
    );
    claimedSessions = sessionRes.rows;
  } catch (err) {
    const pgError = err as { code?: string; constraint?: string };
    const duplicateCharge = pgError.code === "23505" && (
      pgError.constraint === "uq_telegram_checkout_sessions_provider_charge"
      || pgError.constraint === "uq_telegram_checkout_sessions_telegram_charge"
    );
    if (!duplicateCharge) throw err;

    console.error("[payment-handler] payment charge already belongs to another checkout session");
    await paymentZurManuellenPruefung({
      source: "telegram_session_charge_conflict", payment, chatId,
      payload: { session_id: sessionId, reason: "session-unique-claim-conflict" },
    });
    await sendMessage(botToken, chatId,
      `⚠ Payment ${payment.telegram_payment_charge_id} is already linked to another order. ` +
      "We will review it manually.",
    ).catch(() => {});
    return true;
  }
  const checkoutSession = claimedSessions[0];
  if (!checkoutSession) {
    const existingSession = await query<{
      customer_id: string; total_cents: number; order_id: string | null; status: string;
      telegram_payment_charge_id: string | null; provider_payment_charge_id: string | null;
      aktualisiert_am: string | Date;
    }>(
      `SELECT customer_id, total_cents, order_id, status,
              telegram_payment_charge_id, provider_payment_charge_id, aktualisiert_am
       FROM sebo.telegram_checkout_sessions WHERE id = $1 LIMIT 1`,
      [sessionId],
    );
    const existing = existingSession.rows[0];
    if (!existing) {
      console.error("[payment-handler] telegram checkout session not found:", sessionId);
      await paymentZurManuellenPruefung({
        source: "telegram_session_missing", payment, chatId,
        payload: { session_id: sessionId, reason: "missing-session-after-validation" },
      });
      return true;
    }
    const ownsCharges = existing.telegram_payment_charge_id === payment.telegram_payment_charge_id
      && existing.provider_payment_charge_id === payment.provider_payment_charge_id;
    if (!ownsCharges) {
      await paymentZurManuellenPruefung({
        source: "telegram_session_charge_mismatch", customerId: existing.customer_id,
        payment, chatId, payload: { session_id: sessionId, reason: "session-charge-mismatch" },
      });
      await sendMessage(botToken, chatId,
        `⚠ Payment ${payment.telegram_payment_charge_id} is already linked to another order. ` +
        "We will review it manually.",
      ).catch(() => {});
      return true;
    }
    if (existing.status === "paid" && existing.order_id) {
      const linkedOrder = await query<{ id: string; order_number: number; status: string }>(
        `SELECT id, order_number, status FROM sebo.orders WHERE id = $1 LIMIT 1`,
        [existing.order_id],
      );
      const order = linkedOrder.rows[0];
      if (!order) {
        console.error("[payment-handler] linked telegram order missing:", existing.order_id);
        await paymentZurManuellenPruefung({
          source: "telegram_paid_order_missing", customerId: existing.customer_id,
          payment, chatId, payload: { session_id: sessionId, order_id: existing.order_id },
        });
        return true;
      }
      return telegramSessionOrderFinalisieren({
        sessionId,
        claimToken: null,
        order,
        totalCents: existing.total_cents,
        payment,
        chatId,
        botToken,
        replay: true,
      });
    }
    // Eine parallele Verarbeitung hält den atomaren Claim oder die Session ist
    // nicht sicher zuordenbar. Ohne Claim und vorbereiteten Link keine Order.
    return false;
  }

  if (!checkoutSession.order_id) {
    await paymentZurManuellenPruefung({
      source: "telegram_session_without_order", customerId: checkoutSession.customer_id,
      payment, chatId, payload: { session_id: checkoutSession.id, reason: "order-id-null" },
      session: { id: checkoutSession.id, claimToken: checkoutSession.claim_token },
    });
    await sendMessage(botToken, chatId,
      `⚠ Payment received (${payment.telegram_payment_charge_id}), but the invoice was not ` +
      "pre-linked to an order. We will review your payment manually.",
    ).catch(() => {});
    return true;
  }

  if (checkoutSession.order_id) {
    const preparedOrder = await query<{ id: string; order_number: number; status: string }>(
      `SELECT id, order_number, status
         FROM sebo.orders
        WHERE id = $1
        LIMIT 1`,
      [checkoutSession.order_id],
    );
    const order = preparedOrder.rows[0];
    if (!order) {
      console.error("[payment-handler] prepared telegram order is not pending", checkoutSession.order_id);
      await paymentZurManuellenPruefung({
        source: "telegram_prepared_order_missing", customerId: checkoutSession.customer_id,
        payment, chatId, payload: { session_id: checkoutSession.id, order_id: checkoutSession.order_id },
        session: { id: checkoutSession.id, claimToken: checkoutSession.claim_token },
      });
      return true;
    }
    return telegramSessionOrderFinalisieren({
      sessionId: checkoutSession.id,
      claimToken: checkoutSession.claim_token,
      order,
      totalCents: checkoutSession.total_cents,
      payment,
      chatId,
      botToken,
    });
  }
  return false;
}

async function telegramSessionOrderFinalisieren(input: {
  sessionId: string;
  claimToken: string | null;
  order: { id: string; order_number: number; status: string };
  totalCents: number;
  payment: TelegramSuccessfulPayment;
  chatId: number;
  botToken: string;
  replay?: boolean;
}): Promise<boolean> {
  const { sessionId, claimToken, order, totalCents, payment, chatId, botToken, replay = false } = input;
  let transition: Awaited<ReturnType<typeof telegramCheckoutZahlungFinalisieren>>;
  try {
    transition = await telegramCheckoutZahlungFinalisieren({
      sessionId,
      claimToken,
      orderId: order.id,
      telegramPaymentChargeId: payment.telegram_payment_charge_id,
      providerPaymentChargeId: payment.provider_payment_charge_id,
      currency: payment.currency,
      totalAmount: payment.total_amount,
    });
  } catch (err) {
    const pgError = err as { code?: string };
    if (pgError.code !== "23505") throw err;
    await paymentZurManuellenPruefung({
      source: "telegram_finalization_claim_conflict", payment, chatId,
      payload: { session_id: sessionId, order_id: order.id, reason: "global-claim-23505" },
      session: claimToken ? { id: sessionId, claimToken } : undefined,
    });
    await sendMessage(botToken, chatId,
      `⚠ Payment ${payment.telegram_payment_charge_id} is already linked to another transaction. ` +
      "The order was not marked as paid; we will review the payment manually.",
    ).catch(() => {});
    return true;
  }
  if (transition === "lost-claim") return false;
  if (transition === "charge-conflict" || transition === "invalid-order") {
    await paymentZurManuellenPruefung({
      source: `telegram_finalization_${transition}`, payment, chatId,
      payload: { session_id: sessionId, order_id: order.id, reason: transition },
      session: claimToken ? { id: sessionId, claimToken } : undefined,
    });
    await sendMessage(botToken, chatId,
      `⚠ Payment ${payment.telegram_payment_charge_id} requires manual review. ` +
      "The order was not marked as paid.",
    ).catch(() => {});
    return true;
  }

  if (transition === "transitioned") await orderPaidFinalisierungAnstossen(order.id);
  await telegramBestellbestaetigungSenden({
    order,
    totalCents,
    payment,
    chatId,
    botToken,
    replay: replay || transition === "replay",
  });
  return true;
}

async function telegramBestellbestaetigungSenden(input: {
  order: { id: string; order_number: number };
  totalCents: number;
  payment: TelegramSuccessfulPayment;
  chatId: number;
  botToken: string;
  replay?: boolean;
}): Promise<void> {
  const { order, totalCents, payment, chatId, botToken, replay = false } = input;
  const bestellnr = `GDT-${String(order.order_number).padStart(4, "0")}`;
  const headline = replay ? "✓ Payment already processed." : `✓ Order ${bestellnr} confirmed!`;
  await sendMessage(botToken, chatId,
    `${headline}\n\n` +
    `Total: ${(totalCents / 100).toFixed(2)} ${payment.currency}\n` +
    `Payment: ${payment.telegram_payment_charge_id.slice(0, 12)}…`,
    { reply_markup: { inline_keyboard: [[orderDetailButton(getSiteUrl(), order.id)]] } },
  ).catch(() => {});
}
