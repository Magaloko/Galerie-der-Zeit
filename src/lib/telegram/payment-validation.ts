import { query } from "@/lib/db";
import {
  TelegramCheckoutPreparationError,
  telegramCheckoutOrderVorbereiten,
} from "@/lib/db/telegram-checkout";
import type { Address } from "@/types/commerce";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface LegacyPaymentPayload {
  cid: string;
  items: Array<[string, number]>;
}

interface SessionPaymentPayload {
  sid: string;
}

type PaymentPayload = LegacyPaymentPayload | SessionPaymentPayload;

export interface TelegramPaymentValidationInput {
  invoice_payload: string;
  currency: string;
  total_amount: number;
  telegramUserId: number;
  /** Successful-payment retries may resume a previously claimed/failed session.
   * Pre-checkout validation leaves this false. */
  allowRetryableSession?: boolean;
  telegramPaymentChargeId?: string;
  providerPaymentChargeId?: string;
  shippingAddress?: Address;
}

export type TelegramPaymentValidationResult =
  | { ok: true; payload: PaymentPayload }
  | { ok: false; code: string; message: string };

export async function validateTelegramPayment(
  input: TelegramPaymentValidationInput,
): Promise<TelegramPaymentValidationResult> {
  const payload = parsePayload(input.invoice_payload);
  if (!payload) return reject("invalid-payload", "Invalid order data. Please reopen your cart.");

  if ("sid" in payload) {
    const session = await query<{
      id: string; customer_id: string; telegram_chat_id: string | number; status: string;
      currency: string; total_cents: number; expires_at: string;
      telegram_payment_charge_id: string | null; provider_payment_charge_id: string | null;
    }>(
      `SELECT id, customer_id, telegram_chat_id, status, currency, total_cents, expires_at,
              telegram_payment_charge_id, provider_payment_charge_id
       FROM sebo.telegram_checkout_sessions
       WHERE id = $1
       LIMIT 1`,
      [payload.sid],
    );
    const row = session.rows[0];
    if (!row) return reject("missing-session", "Order is no longer available. Please reopen your cart.");
    const statusAllowed = row.status === "pending"
      || (input.allowRetryableSession === true
        && (row.status === "processing" || row.status === "failed" || row.status === "paid"));
    if (!statusAllowed) return reject("session-status", "This invoice has already been processed. Please reopen your cart.");
    if (input.allowRetryableSession !== true && new Date(row.expires_at).getTime() < Date.now()) {
      return reject("session-expired", "This invoice has expired. Please reopen your cart.");
    }
    if (row.status !== "pending" && input.allowRetryableSession === true) {
      const chargesMatch = Boolean(input.telegramPaymentChargeId)
        && Boolean(input.providerPaymentChargeId)
        && row.telegram_payment_charge_id === input.telegramPaymentChargeId
        && row.provider_payment_charge_id === input.providerPaymentChargeId;
      if (!chargesMatch) {
        return reject("session-charge-mismatch", "Payment does not match the previously processed transaction.");
      }
    }
    if (Number(row.telegram_chat_id) !== input.telegramUserId) {
      return reject("customer-mismatch", "Telegram account does not match this order.");
    }
    if (row.currency !== input.currency) {
      return reject("currency-mismatch", "Order currency changed. Please reopen your cart.");
    }
    if (!Number.isSafeInteger(input.total_amount) || Number(row.total_cents) !== input.total_amount) {
      return reject("amount-mismatch", "Price changed. Please reopen your cart and confirm the order again.");
    }
    if (input.allowRetryableSession !== true) {
      try {
        await telegramCheckoutOrderVorbereiten({
          sessionId: payload.sid,
          telegramUserId: input.telegramUserId,
          currency: input.currency,
          totalAmount: input.total_amount,
          shippingAddress: input.shippingAddress,
        });
      } catch (error) {
        if (error instanceof TelegramCheckoutPreparationError) {
          return reject(error.code, error.message);
        }
        throw error;
      }
    }
    return { ok: true, payload };
  }

  const legacyPayload = payload as LegacyPaymentPayload;
  if (input.allowRetryableSession !== true) {
    return reject("legacy-checkout-unsafe", "This invoice has expired. Please reopen your cart and create a new order.");
  }

  const customer = await query<{ id: string; telegram_chat_id: number | null }>(
    `SELECT id, telegram_chat_id FROM sebo.customers WHERE id = $1 LIMIT 1`,
    [legacyPayload.cid],
  );
  const customerRow = customer.rows[0];
  if (!customerRow || Number(customerRow.telegram_chat_id) !== input.telegramUserId) {
    return reject("customer-mismatch", "Telegram account does not match this order.");
  }

  const quantities = new Map<string, number>();
  for (const [id, quantity] of legacyPayload.items) {
    quantities.set(id, (quantities.get(id) ?? 0) + quantity);
  }

  const products = await query<{
    id: string;
    preis: string;
    lagerbestand: number;
    verkauft: boolean;
    waehrung: string;
  }>(
    `SELECT id, preis, lagerbestand, verkauft, waehrung
       FROM sebo.produkte
      WHERE id = ANY($1::uuid[])`,
    [Array.from(quantities.keys())],
  );

  if (products.rows.length !== quantities.size) {
    return reject("missing-product", "One of the pieces is no longer available.");
  }

  let expectedTotal = 0;
  let expectedCurrency: string | null = null;
  for (const product of products.rows) {
    const quantity = quantities.get(product.id) ?? 0;
    if (product.verkauft || product.lagerbestand < quantity) {
      return reject("unavailable", "One of the pieces is already sold or out of stock.");
    }
    if (expectedCurrency && expectedCurrency !== product.waehrung) {
      return reject("mixed-currency", "Items in different currencies cannot be paid together.");
    }
    expectedCurrency = product.waehrung;
    expectedTotal += Math.round(Number(product.preis) * 100) * quantity;
  }

  if (expectedCurrency !== input.currency) {
    return reject("currency-mismatch", "Order currency changed. Please reopen your cart.");
  }
  if (!Number.isSafeInteger(input.total_amount) || expectedTotal !== input.total_amount) {
    return reject("amount-mismatch", "Price changed. Please reopen your cart and confirm the order again.");
  }

  return { ok: true, payload };
}

function parsePayload(raw: string): PaymentPayload | null {
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    if (typeof value.sid === "string" && UUID.test(value.sid)) {
      return { sid: value.sid };
    }
    if (typeof value.cid !== "string" || !UUID.test(value.cid) || !Array.isArray(value.items) || value.items.length === 0 || value.items.length > 10) {
      return null;
    }
    const items: Array<[string, number]> = [];
    for (const item of value.items) {
      if (!Array.isArray(item) || item.length !== 2) return null;
      const [id, quantity] = item;
      if (typeof id !== "string" || !UUID.test(id) || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) return null;
      items.push([id, quantity]);
    }
    return { cid: value.cid, items };
  } catch {
    return null;
  }
}

function reject(code: string, message: string): TelegramPaymentValidationResult {
  return { ok: false, code, message };
}
