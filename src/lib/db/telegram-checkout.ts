import { withTransaction } from "@/lib/db";
import {
  InventoryUnavailableError,
  orderErstellenMitClient,
  type OrderCreateInput,
} from "@/lib/db/orders";
import { telegramPlatzhalterEmail } from "@/lib/utils/email";
import type { Address, Order } from "@/types/commerce";
import { randomUUID } from "node:crypto";

export interface TelegramManualReconciliationInput {
  source: string;
  customerId?: string | null;
  telegramChatId: number;
  telegramPaymentChargeId: string;
  providerPaymentChargeId: string;
  amountMinor: number;
  currency: string;
  payload: Record<string, unknown>;
  /** Wenn gesetzt, wird nur der weiterhin eigene processing-Claim fail-closed. */
  session?: { id: string; claimToken: string };
}

/**
 * Gemeinsamer, transaktionaler Sicherheitsanker für bereits belastete Telegram-
 * Zahlungen. Der Reconciliation-Datensatz wird idempotent über die Telegram-
 * Charge angelegt und die Provider-Charge global geclaimt. Ein fremder Claim
 * wird niemals überschrieben; sein Owner wird stattdessen am Datensatz
 * revisionssicher als Konflikt festgehalten.
 */
export async function telegramPaymentManuellAbgleichen(
  input: TelegramManualReconciliationInput,
): Promise<"claimed" | "conflict"> {
  return withTransaction(async (client) => {
    if (input.session) {
      await client.query(
        `UPDATE sebo.telegram_checkout_sessions
            SET status = 'failed', aktualisiert_am = now()
          WHERE id = $1 AND status = 'processing' AND claim_token = $2
            AND telegram_payment_charge_id = $3
            AND provider_payment_charge_id = $4`,
        [input.session.id, input.session.claimToken, input.telegramPaymentChargeId, input.providerPaymentChargeId],
      );
    }

    const proposedId = randomUUID();
    const reconciliation = await client.query<{ id: string; claim_owner_key: string }>(
      `INSERT INTO sebo.payment_manual_reconciliations
         (id, source, customer_id, telegram_chat_id, telegram_payment_charge_id,
          provider_payment_charge_id, amount_minor, currency, payload,
          claim_status, claim_owner_key)
       VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, 'claimed', 'manual:' || $1::uuid::text)
       ON CONFLICT (telegram_payment_charge_id, provider_payment_charge_id, amount_minor, currency) DO UPDATE
         SET payload = sebo.payment_manual_reconciliations.payload || EXCLUDED.payload,
             aktualisiert_am = now()
       RETURNING id, claim_owner_key`,
      [
        proposedId, input.source, input.customerId ?? null, input.telegramChatId,
        input.telegramPaymentChargeId, input.providerPaymentChargeId,
        input.amountMinor, input.currency.toUpperCase(), JSON.stringify(input.payload),
      ],
    );
    const record = reconciliation.rows[0];
    const claim = await client.query<{ owner_key: string }>(
      `INSERT INTO sebo.global_payment_provider_reference_claims
         (provider_reference, order_id, owner_key, source)
       VALUES ($1, NULL, $2, $3)
       ON CONFLICT (provider_reference) DO UPDATE SET aktualisiert_am = now()
         WHERE sebo.global_payment_provider_reference_claims.owner_key = EXCLUDED.owner_key
           AND sebo.global_payment_provider_reference_claims.order_id IS NULL
       RETURNING owner_key`,
      [input.providerPaymentChargeId, record.claim_owner_key, input.source],
    );
    if (claim.rowCount === 1) {
      await client.query(
        `UPDATE sebo.payment_manual_reconciliations
            SET claim_status = 'claimed', conflicting_owner_key = NULL,
                conflicting_order_id = NULL, aktualisiert_am = now()
          WHERE id = $1`,
        [record.id],
      );
      return "claimed";
    }

    const conflict = await client.query<{ owner_key: string; order_id: string | null }>(
      `SELECT owner_key, order_id
         FROM sebo.global_payment_provider_reference_claims
        WHERE provider_reference = $1
        FOR SHARE`,
      [input.providerPaymentChargeId],
    );
    const owner = conflict.rows[0];
    if (!owner) throw new Error("Globaler Payment-Claim verschwand während Reconciliation");
    await client.query(
      `UPDATE sebo.payment_manual_reconciliations
          SET claim_status = 'conflict', conflicting_owner_key = $2,
              conflicting_order_id = $3, aktualisiert_am = now()
        WHERE id = $1`,
      [record.id, owner.owner_key, owner.order_id],
    );
    return "conflict";
  });
}

export type TelegramCheckoutPreparationCode =
  | "missing-session"
  | "session-status"
  | "session-expired"
  | "customer-mismatch"
  | "currency-mismatch"
  | "amount-mismatch"
  | "order-payment-claimed"
  | "unavailable";

export class TelegramCheckoutPreparationError extends Error {
  constructor(
    readonly code: TelegramCheckoutPreparationCode,
    message: string,
  ) {
    super(message);
    this.name = "TelegramCheckoutPreparationError";
  }
}

export interface TelegramCheckoutPreparationInput {
  sessionId: string;
  telegramUserId: number;
  currency: string;
  totalAmount: number;
  shippingAddress?: Address;
}

/**
 * Erzeugt oder reaktiviert die zur Telegram-Session gehörende Pending-Order in
 * derselben Transaktion, in der die Session gelockt und verknüpft wird. Erst
 * nach erfolgreichem Abschluss darf pre_checkout_query mit ok=true beantwortet
 * werden. Dadurch existiert vor der Providerbelastung bereits eine atomare
 * Inventory-Reservation.
 */
export async function telegramCheckoutOrderVorbereiten(
  input: TelegramCheckoutPreparationInput,
): Promise<Order> {
  return withTransaction(async (client) => {
    const sessionResult = await client.query<{
      id: string;
      customer_id: string;
      telegram_chat_id: string | number;
      status: string;
      currency: string;
      total_cents: number;
      expires_at: Date;
      order_input: OrderCreateInput;
      order_id: string | null;
    }>(
      `SELECT id, customer_id, telegram_chat_id, status, currency, total_cents,
              expires_at, order_input, order_id
         FROM sebo.telegram_checkout_sessions
        WHERE id = $1
        FOR UPDATE`,
      [input.sessionId],
    );
    const session = sessionResult.rows[0];
    if (!session) {
      throw new TelegramCheckoutPreparationError("missing-session", "Заказ больше недоступен. Откройте корзину заново.");
    }
    if (session.status !== "pending") {
      throw new TelegramCheckoutPreparationError("session-status", "Этот счёт уже обработан. Откройте корзину заново.");
    }
    if (new Date(session.expires_at).getTime() < Date.now()) {
      throw new TelegramCheckoutPreparationError("session-expired", "Счёт устарел. Откройте корзину заново.");
    }
    if (Number(session.telegram_chat_id) !== input.telegramUserId) {
      throw new TelegramCheckoutPreparationError("customer-mismatch", "Аккаунт Telegram не совпадает с заказом.");
    }
    if (session.currency !== input.currency) {
      throw new TelegramCheckoutPreparationError("currency-mismatch", "Валюта заказа изменилась. Откройте корзину заново.");
    }
    if (!Number.isSafeInteger(input.totalAmount) || Number(session.total_cents) !== input.totalAmount) {
      throw new TelegramCheckoutPreparationError("amount-mismatch", "Цена изменилась. Откройте корзину и подтвердите заказ снова.");
    }

    if (session.order_id) {
      const existing = await client.query<Order & { has_provider_record: boolean }>(
        `SELECT o.*,
                EXISTS (
                  SELECT 1 FROM sebo.payment_provider_records ppr
                   WHERE ppr.order_id = o.id
                ) AS has_provider_record
           FROM sebo.orders o
          WHERE o.id = $1 AND o.customer_id = $2
          FOR UPDATE`,
        [session.order_id, session.customer_id],
      );
      const order = existing.rows[0];
      if (!order || order.status !== "pending"
        || (order.payment_method !== null && order.payment_method !== "telegram_payments")
        || order.payment_reference !== null
        || order.stripe_session_id !== null
        || order.stripe_payment_intent !== null
        || order.kaspi_payment_id !== null
        || order.bezahlt_am !== null
        || order.has_provider_record) {
        throw new TelegramCheckoutPreparationError(
          "order-payment-claimed",
          "Для заказа уже начат другой платёж.",
        );
      }
      const active = await client.query<{ count: number }>(
        `SELECT count(*)::int AS count
           FROM sebo.inventory_reservations
          WHERE order_id = $1 AND status = 'active' AND expires_at > now()`,
        [order.id],
      );
      if (active.rows[0]?.count !== session.order_input.items.length) {
        throw new TelegramCheckoutPreparationError("unavailable", "Один из товаров больше недоступен.");
      }
      await client.query(
        `UPDATE sebo.inventory_reservations
            SET expires_at = GREATEST(expires_at, now() + interval '10 minutes'),
                aktualisiert_am = now()
          WHERE order_id = $1 AND status = 'active'`,
        [order.id],
      );
      await client.query(
        `UPDATE sebo.orders SET payment_method = 'telegram_payments' WHERE id = $1`,
        [order.id],
      );
      return order;
    }

    const customerResult = await client.query<{
      email: string | null;
      vorname: string | null;
      nachname: string | null;
      customer_type: string;
    }>(
      `SELECT email, vorname, nachname, customer_type
         FROM sebo.customers
        WHERE id = $1
        FOR SHARE`,
      [session.customer_id],
    );
    const customer = customerResult.rows[0];
    if (!customer) {
      throw new TelegramCheckoutPreparationError("customer-mismatch", "Аккаунт покупателя больше недоступен.");
    }

    const address = input.shippingAddress;
    const orderInput: OrderCreateInput = {
      ...session.order_input,
      customer_id: session.customer_id,
      customer_email: customer.email ?? telegramPlatzhalterEmail(input.telegramUserId),
      customer_name: session.order_input.customer_name
        ?? [customer.vorname, customer.nachname].filter(Boolean).join(" ")
        ?? null,
      customer_type: customer.customer_type,
      billing_address: address ?? session.order_input.billing_address,
      shipping_address: address ?? session.order_input.shipping_address,
      kunden_notiz: `Telegram-Payments vorbereitet (session: ${session.id})`,
    };

    let order: Order;
    try {
      order = await orderErstellenMitClient(client, orderInput);
    } catch (error) {
      if (error instanceof InventoryUnavailableError) {
        throw new TelegramCheckoutPreparationError("unavailable", "Один из товаров больше недоступен.");
      }
      throw error;
    }

    const linked = await client.query(
      `UPDATE sebo.telegram_checkout_sessions
          SET order_id = $1, aktualisiert_am = now()
        WHERE id = $2 AND status = 'pending' AND order_id IS NULL`,
      [order.id, session.id],
    );
    if (linked.rowCount !== 1) {
      throw new TelegramCheckoutPreparationError("session-status", "Этот счёт уже обработан. Откройте корзину заново.");
    }
    await client.query(
      `UPDATE sebo.orders SET payment_method = 'telegram_payments' WHERE id = $1`,
      [order.id],
    );
    return order;
  });
}

export type TelegramCheckoutPaymentTransition =
  | "transitioned"
  | "replay"
  | "lost-claim"
  | "charge-conflict"
  | "invalid-order";

export interface TelegramCheckoutPaymentInput {
  sessionId: string;
  claimToken: string | null;
  orderId: string;
  telegramPaymentChargeId: string;
  providerPaymentChargeId: string;
  currency: string;
  totalAmount: number;
}

/**
 * Atomare Successful-Payment-Transition. Lock-Reihenfolge ist immer
 * Telegram-Session -> Order. Nur der aktuelle Claim-Token-Inhaber darf eine
 * processing-Session bezahlen; paid-Replays sind ausschließlich mit exakt
 * denselben Charges und derselben Order erlaubt.
 */
export async function telegramCheckoutZahlungFinalisieren(
  input: TelegramCheckoutPaymentInput,
): Promise<TelegramCheckoutPaymentTransition> {
  return withTransaction(async (client) => {
    const sessionResult = await client.query<{
      customer_id: string;
      status: string;
      currency: string;
      total_cents: number;
      order_id: string | null;
      claim_token: string | null;
      telegram_payment_charge_id: string | null;
      provider_payment_charge_id: string | null;
      expected_reservations: number;
    }>(
      `SELECT customer_id, status, currency, total_cents, order_id, claim_token,
              telegram_payment_charge_id, provider_payment_charge_id,
              COALESCE(jsonb_array_length(order_input->'items'), 0)::int AS expected_reservations
         FROM sebo.telegram_checkout_sessions
        WHERE id = $1
        FOR UPDATE`,
      [input.sessionId],
    );
    const session = sessionResult.rows[0];
    if (!session) return "lost-claim";

    const ownsCharges = session.telegram_payment_charge_id === input.telegramPaymentChargeId
      && session.provider_payment_charge_id === input.providerPaymentChargeId;
    const sameOrder = session.order_id === input.orderId;
    // Niemals eine vom Input erratene Order übernehmen: NULL und Abweichung
    // sind sowohl im Erstlauf als auch im Replay endgültig fail-closed.
    if (!session.order_id || !sameOrder) return "invalid-order";
    if (!ownsCharges) return "charge-conflict";
    if (session.currency !== input.currency || Number(session.total_cents) !== input.totalAmount) {
      return "invalid-order";
    }
    const isReplay = session.status === "paid";
    if (!isReplay && (session.status !== "processing"
      || !input.claimToken || session.claim_token !== input.claimToken)) return "lost-claim";

    const orderResult = await client.query<{
      id: string;
      status: string;
      payment_status: string;
      payment_method: string | null;
      payment_reference: string | null;
      stripe_session_id: string | null;
      stripe_payment_intent: string | null;
      kaspi_payment_id: string | null;
      bezahlt_am: Date | null;
      anzahlung_bezahlt_am: Date | null;
      waehrung: string;
      total_cents: number;
    }>(
      `SELECT id, status, payment_status, payment_method, payment_reference,
              stripe_session_id, stripe_payment_intent, kaspi_payment_id,
              bezahlt_am, anzahlung_bezahlt_am, waehrung, total_cents
         FROM sebo.orders
        WHERE id = $1
        FOR UPDATE`,
      [input.orderId],
    );
    const order = orderResult.rows[0];
    if (!order) return "invalid-order";

    const customer = await client.query<{ matches: boolean }>(
      `SELECT customer_id = $2::uuid AS matches FROM sebo.orders WHERE id = $1`,
      [order.id, session.customer_id],
    );
    if (!customer.rows[0]?.matches
      || order.waehrung !== input.currency
      || Number(order.total_cents) !== input.totalAmount
      || order.stripe_session_id !== null
      || order.stripe_payment_intent !== null
      || order.kaspi_payment_id !== null) return "invalid-order";

    const providerRecords = await client.query<{
      provider: string; payment_method: string; status: string;
      amount_cents: number; waehrung: string; provider_reference: string | null;
      idempotency_key: string;
    }>(
      `SELECT provider, payment_method, status, amount_cents, waehrung,
              provider_reference, idempotency_key
         FROM sebo.payment_provider_records
        WHERE order_id = $1
        FOR UPDATE`,
      [order.id],
    );
    // Ein exakt identischer Telegram-paid-Record ist als Crash-/Replay-Artefakt
    // erlaubt. Jeder andere Provider, jede andere Referenz oder Summe sperrt.
    const providerRecordsCompatible = providerRecords.rows.every((record) =>
      record.provider === "telegram_payments"
      && record.payment_method === "telegram_payments"
      && record.status === "paid"
      && Number(record.amount_cents) === input.totalAmount
      && record.waehrung === input.currency
      && record.provider_reference === input.providerPaymentChargeId
      && record.idempotency_key === `status:paid:${input.providerPaymentChargeId}`
    );
    if (!providerRecordsCompatible) return "invalid-order";

    const globalClaim = await client.query<{ order_id: string | null; owner_key: string }>(
      `SELECT order_id, owner_key
         FROM sebo.global_payment_provider_reference_claims
        WHERE provider_reference = $1
        FOR SHARE`,
      [input.providerPaymentChargeId],
    );
    const existingClaim = globalClaim.rows[0];
    if (existingClaim && (existingClaim.order_id !== order.id
      || existingClaim.owner_key !== `order:${order.id}`)) return "charge-conflict";

    if (isReplay) {
      const replayValid = ["paid", "fulfilled", "completed"].includes(order.status)
        && order.payment_status === "paid"
        && order.payment_method === "telegram_payments"
        && order.payment_reference === input.providerPaymentChargeId
        && order.bezahlt_am !== null
        && order.anzahlung_bezahlt_am === null
        && providerRecords.rows.length === 1
        && existingClaim?.order_id === order.id
        && existingClaim.owner_key === `order:${order.id}`;
      return replayValid ? "replay" : "invalid-order";
    }

    if (order.status !== "pending"
      || !["unpaid", "pending", "failed"].includes(order.payment_status)
      || (order.payment_method !== null && order.payment_method !== "telegram_payments")
      || (order.payment_reference !== null && order.payment_reference !== input.providerPaymentChargeId)
      || order.bezahlt_am !== null
      || order.anzahlung_bezahlt_am !== null) return "invalid-order";

    const reservationResult = await client.query<{ count: number }>(
      `SELECT count(*)::int AS count
         FROM sebo.inventory_reservations
        WHERE order_id = $1 AND status = 'active' AND expires_at > now()`,
      [order.id],
    );
    if (reservationResult.rows[0]?.count !== session.expected_reservations) {
      return "invalid-order";
    }

    const conflictResult = await client.query<{ conflict: boolean }>(
      `SELECT EXISTS (
         SELECT 1
           FROM sebo.orders other_order
          WHERE other_order.id <> $1
            AND (
              other_order.stripe_payment_intent = $2
              OR other_order.payment_reference = $2
            )
         UNION ALL
         SELECT 1
           FROM sebo.payment_provider_records ppr
          WHERE ppr.order_id <> $1
            AND ppr.provider_reference = $2
       ) AS conflict`,
      [order.id, input.providerPaymentChargeId],
    );
    if (conflictResult.rows[0]?.conflict) return "charge-conflict";

    const paymentMeta = {
      telegram_checkout_session_id: input.sessionId,
      telegram_payment_charge_id: input.telegramPaymentChargeId,
      telegram_provider_payment_charge_id: input.providerPaymentChargeId,
      provider_payment_charge_id: input.providerPaymentChargeId,
      currency: input.currency,
      paid_at: new Date().toISOString(),
    };
    await client.query(
      `UPDATE sebo.orders
          SET status = 'paid',
              payment_method = 'telegram_payments',
              payment_status = 'paid',
              payment_reference = COALESCE(payment_reference, $2),
              payment_meta = payment_meta || $3::jsonb,
              bezahlt_am = COALESCE(bezahlt_am, now()),
              aktualisiert_am = now()
        WHERE id = $1`,
      [order.id, input.providerPaymentChargeId, JSON.stringify(paymentMeta)],
    );
    await client.query(
      `INSERT INTO sebo.payment_provider_records
         (order_id, provider, payment_method, event_type, direction, status,
          amount_cents, waehrung, provider_reference, idempotency_key, metadata)
       VALUES ($1, 'telegram_payments', 'telegram_payments', 'status_update',
               'charge', 'paid', $2, $3, $4, $5, $6::jsonb)
       ON CONFLICT (order_id, idempotency_key)
       DO UPDATE SET status = 'paid',
                     provider_reference = EXCLUDED.provider_reference,
                     metadata = sebo.payment_provider_records.metadata || EXCLUDED.metadata,
                     aktualisiert_am = now()`,
      [
        order.id,
        input.totalAmount,
        input.currency,
        input.providerPaymentChargeId,
        `status:paid:${input.providerPaymentChargeId}`,
        JSON.stringify({ source: "telegramCheckoutZahlungFinalisieren", ...paymentMeta }),
      ],
    );
    await client.query(
      `INSERT INTO sebo.order_paid_effects (order_id, effect_type)
       SELECT $1, effect_type
         FROM unnest(ARRAY['coupon','loyalty_redeem','loyalty_credit','notification','email']::text[]) AS effect_type
       ON CONFLICT (order_id, effect_type) DO NOTHING`,
      [order.id],
    );
    const sessionUpdated = await client.query(
      `UPDATE sebo.telegram_checkout_sessions
          SET status = 'paid', order_id = $1, aktualisiert_am = now()
        WHERE id = $2
          AND status = 'processing'
          AND claim_token = $3
          AND telegram_payment_charge_id = $4
          AND provider_payment_charge_id = $5`,
      [
        order.id,
        input.sessionId,
        input.claimToken,
        input.telegramPaymentChargeId,
        input.providerPaymentChargeId,
      ],
    );
    if (sessionUpdated.rowCount !== 1) throw new Error("Telegram-Claim während Finalisierung verloren");
    return "transitioned";
  });
}
