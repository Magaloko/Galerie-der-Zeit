import { query, withTransaction } from "./index";
import type { PaymentMethod, PaymentStatus } from "@/types/commerce";

/* ──────────────────────────────────────────────────────────────────────────
 * Order-Payment-Helper
 *
 * Trennt Payment-Updates von order.status-Updates (orders.ts), weil die
 * beiden separate Lifecycles haben:
 *
 *   order.status   — pending → paid → fulfilled → completed
 *   payment_status — unpaid → pending → (partial) → paid
 *
 * Phase 9 ergänzt provider-neutrale Payment Provider Records. Die bestehenden
 * Order-Felder bleiben primäre Kompatibilitätsschicht; Records sind die
 * auditierbare Medusa-nahe Event-Schicht.
 * ────────────────────────────────────────────────────────────────────────── */

export interface SetMethodArgs {
  method:           PaymentMethod;
  status?:          PaymentStatus;
  meta?:            Record<string, unknown>;
  anzahlung_cents?: number | null;
  payment_reference?: string;
}

export type PaymentProviderDirection = "charge" | "refund" | "adjustment";

function providerFrom(method?: string | null, meta?: Record<string, unknown> | null): string {
  if (typeof meta?.provider === "string" && meta.provider.trim()) return meta.provider.trim();
  if (meta?.stripe_payment_intent || meta?.stripe_session_id) return "stripe";
  if (meta?.telegram_payment_charge_id || meta?.telegram_provider_payment_charge_id) return "telegram_payments";
  if (meta?.kaspi_payment_id || meta?.kaspiOrderId) return "kaspi";
  if (method?.startsWith("stripe")) return "stripe";
  if (method === "telegram_payments") return "telegram_payments";
  if (method === "kaspi") return "kaspi";
  if (method === "bank_transfer") return "bank_transfer";
  if (method === "vor_ort" || method === "vor_ort_anzahlung") return "manual";
  return method || "manual";
}

function providerReferenceFrom(meta?: Record<string, unknown> | null, fallback?: string | null): string | null {
  const candidates = [
    meta?.stripe_payment_intent,
    meta?.stripe_session_id,
    meta?.telegram_payment_charge_id,
    meta?.telegram_provider_payment_charge_id,
    meta?.kaspi_payment_id,
    meta?.kaspiOrderId,
    fallback,
  ];
  const value = candidates.find((v) => typeof v === "string" && v.trim());
  return typeof value === "string" ? value.trim() : null;
}

export async function paymentProviderRecordErstellen(input: {
  orderId: string;
  provider?: string | null;
  paymentMethod?: string | null;
  eventType: string;
  direction?: PaymentProviderDirection;
  status: PaymentStatus | "succeeded" | "cancelled" | "recorded";
  amountCents?: number | null;
  waehrung?: string | null;
  providerReference?: string | null;
  idempotencyKey: string;
  metadata?: Record<string, unknown>;
  refundRecordId?: string | null;
  actorId?: string | null;
}): Promise<string> {
  const res = await query<{ id: string }>(
    `INSERT INTO sebo.payment_provider_records
       (order_id, refund_record_id, provider, payment_method, event_type, direction, status,
        amount_cents, waehrung, provider_reference, idempotency_key, metadata, erstellt_von)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13)
     ON CONFLICT (order_id, idempotency_key)
     DO UPDATE SET status = EXCLUDED.status,
                   amount_cents = EXCLUDED.amount_cents,
                   provider_reference = COALESCE(EXCLUDED.provider_reference, sebo.payment_provider_records.provider_reference),
                   metadata = sebo.payment_provider_records.metadata || EXCLUDED.metadata,
                   aktualisiert_am = now()
     RETURNING id`,
    [
      input.orderId,
      input.refundRecordId ?? null,
      input.provider?.trim() || providerFrom(input.paymentMethod, input.metadata ?? null),
      input.paymentMethod ?? null,
      input.eventType,
      input.direction ?? "charge",
      input.status,
      Math.max(0, Math.round(input.amountCents ?? 0)),
      input.waehrung || "KZT",
      input.providerReference?.trim() || null,
      input.idempotencyKey,
      JSON.stringify(input.metadata ?? {}),
      input.actorId ?? null,
    ],
  );
  return res.rows[0].id;
}

/**
 * Claimt die Zahlungsart atomar, bevor ein externer Provider oder eine
 * Offline-Zahlungsreferenz gestartet wird. Derselbe Provider darf einen Retry
 * fortsetzen; ein konkurrierender Provider darf eine pending Order nicht
 * übernehmen.
 */
export async function orderPaymentMethodClaimen(
  orderId: string,
  method: PaymentMethod,
): Promise<boolean> {
  const result = await query<{ id: string }>(
    `UPDATE sebo.orders
     SET payment_method = $2,
         aktualisiert_am = now()
     WHERE id = $1
       AND status = 'pending'
       AND payment_status <> 'paid'
       AND (payment_method IS NULL OR payment_method = $2)
     RETURNING id`,
    [orderId, method],
  );
  return result.rowCount === 1;
}

export type KaspiCreateAttempt =
  | { state: "started" }
  | { state: "processing"; paymentUrl: string | null };

/** Reserviert den externen Kaspi-Create pro Order exakt einmal. */
export async function orderKaspiCreateReservieren(orderId: string): Promise<KaspiCreateAttempt> {
  const inserted = await query<{ id: string }>(
    `INSERT INTO sebo.payment_provider_records
       (order_id, provider, payment_method, event_type, direction, status,
        amount_cents, waehrung, idempotency_key, metadata)
     SELECT id, 'kaspi', 'kaspi', 'provider_create', 'charge', 'pending',
            total_cents, waehrung, 'kaspi:create', '{"state":"processing"}'::jsonb
       FROM sebo.orders
      WHERE id = $1 AND status = 'pending' AND payment_method = 'kaspi'
     ON CONFLICT (order_id, idempotency_key) DO NOTHING
     RETURNING id`,
    [orderId],
  );
  if (inserted.rowCount === 1) return { state: "started" };

  const existing = await query<{
    provider_reference: string | null;
    attempt_url: string | null;
    order_reference: string | null;
    order_url: string | null;
    claim_order_id: string | null;
  }>(
    `SELECT p.provider_reference,
            p.metadata->>'payment_url' AS attempt_url,
            o.payment_meta->>'kaspi_payment_id' AS order_reference,
            o.payment_meta->>'kaspi_payment_url' AS order_url,
            c.order_id::text AS claim_order_id
       FROM sebo.payment_provider_records p
       JOIN sebo.orders o ON o.id = p.order_id
       LEFT JOIN sebo.payment_provider_reference_claims c
         ON c.provider = 'kaspi' AND c.provider_reference = p.provider_reference
      WHERE p.order_id = $1 AND p.idempotency_key = 'kaspi:create'`,
    [orderId],
  );
  const row = existing.rows[0];
  if (!row) return { state: "processing", paymentUrl: null };

  if (row.attempt_url) {
    const consistent = Boolean(
      row.provider_reference
      && row.order_reference === row.provider_reference
      && row.order_url === row.attempt_url
      && row.claim_order_id === orderId,
    );
    if (!consistent) {
      throw new Error("Kaspi-Zahlungsversuch ist inkonsistent und muss abgeglichen werden");
    }
  }
  return { state: "processing", paymentUrl: row.attempt_url };
}

/** Persistiert das replaybare Ergebnis des einmaligen Kaspi-Create. */
export async function orderKaspiCreateAbschliessen(
  orderId: string,
  kaspiOrderId: string,
  paymentUrl: string,
): Promise<void> {
  await query(
    `UPDATE sebo.payment_provider_records
        SET status = 'succeeded',
            provider_reference = $2,
            metadata = metadata || jsonb_build_object(
              'state', 'succeeded',
              'kaspi_order_id', $2::text,
              'payment_url', $3::text
            ),
            aktualisiert_am = now()
      WHERE order_id = $1 AND idempotency_key = 'kaspi:create'`,
    [orderId, kaspiOrderId, paymentUrl],
  );
}

export async function orderKaspiProviderReferenzBindenWennRecoverbar(
  orderId: string,
  kaspiOrderId: string,
  paymentUrl: string | null = null,
): Promise<boolean> {
  return withTransaction(async client => {
    await client.query(
      `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`,
      [`kaspi:${kaspiOrderId}`],
    );

    const order = await client.query<{
      payment_method: string | null;
      payment_meta: Record<string, unknown>;
    }>(
      `SELECT payment_method, payment_meta
         FROM sebo.orders
        WHERE id = $1
        FOR UPDATE`,
      [orderId],
    );
    const row = order.rows[0];
    if (!row || row.payment_method !== "kaspi") return false;

    const currentReference = typeof row.payment_meta?.kaspi_payment_id === "string"
      ? row.payment_meta.kaspi_payment_id
      : null;
    const currentUrl = typeof row.payment_meta?.kaspi_payment_url === "string"
      ? row.payment_meta.kaspi_payment_url
      : null;

    const attempt = await client.query<{
      id: string;
      provider_reference: string | null;
      payment_url: string | null;
    }>(
      `SELECT id, provider_reference, metadata->>'payment_url' AS payment_url
         FROM sebo.payment_provider_records
        WHERE order_id = $1
          AND provider = 'kaspi'
          AND idempotency_key = 'kaspi:create'
        FOR UPDATE`,
      [orderId],
    );
    const attemptRow = attempt.rows[0];
    if (
      !attemptRow
      || (currentReference && currentReference !== kaspiOrderId)
      || (attemptRow.provider_reference && attemptRow.provider_reference !== kaspiOrderId)
      || (paymentUrl && currentUrl && currentUrl !== paymentUrl)
      || (paymentUrl && attemptRow.payment_url && attemptRow.payment_url !== paymentUrl)
      || (currentUrl && attemptRow.payment_url && currentUrl !== attemptRow.payment_url)
    ) return false;

    const effectiveUrl = paymentUrl ?? currentUrl ?? attemptRow.payment_url;

    await client.query(
      `INSERT INTO sebo.payment_provider_reference_claims
         (provider, provider_reference, order_id)
       VALUES ('kaspi', $2, $1)
       ON CONFLICT (provider, provider_reference) DO NOTHING`,
      [orderId, kaspiOrderId],
    );
    const claim = await client.query<{ order_id: string }>(
      `SELECT order_id
         FROM sebo.payment_provider_reference_claims
        WHERE provider = 'kaspi' AND provider_reference = $1`,
      [kaspiOrderId],
    );
    if (claim.rows[0]?.order_id !== orderId) return false;

    await client.query(
      `UPDATE sebo.orders
          SET payment_meta = payment_meta
              || jsonb_build_object(
                   'kaspi_payment_id', $2::text,
                   'kaspi_reference_recovered_at', now()
                 )
              || CASE WHEN $3::text IS NOT NULL
                      THEN jsonb_build_object('kaspi_payment_url', $3::text)
                      ELSE '{}'::jsonb END
        WHERE id = $1
          AND payment_method = 'kaspi'
          AND (
            payment_meta->>'kaspi_payment_id' IS NULL
            OR payment_meta->>'kaspi_payment_id' = $2::text
          )`,
      [orderId, kaspiOrderId, effectiveUrl],
    );
    await client.query(
      `UPDATE sebo.payment_provider_records
          SET status = 'succeeded',
              provider_reference = $2,
              metadata = metadata || jsonb_build_object(
                'state', 'succeeded',
                'kaspi_order_id', $2::text,
                'reference_recovered_by_webhook', $3::text IS NULL
              ) || CASE WHEN $3::text IS NOT NULL
                        THEN jsonb_build_object('payment_url', $3::text)
                        ELSE '{}'::jsonb END,
              aktualisiert_am = now()
        WHERE order_id = $1
          AND provider = 'kaspi'
          AND idempotency_key = 'kaspi:create'`,
      [orderId, kaspiOrderId, effectiveUrl],
    );
    return true;
  });
}

export interface PaymentReconciliationArgs {
  provider: string;
  paymentMethod: PaymentMethod;
  providerReference: string | null;
  eventId: string;
  amountCents: number;
  currency: string;
  meta?: Record<string, unknown>;
}

/**
 * Persistiert einen Provider-Istwert zur manuellen Reconciliation, ohne die
 * Order als bezahlt zu markieren oder den Betrag als erfolgreichen Charge zu
 * summieren.
 */
export async function orderPaymentReconciliationRecorden(
  orderId: string,
  args: PaymentReconciliationArgs,
): Promise<boolean> {
  return withTransaction(async (client) => {
    const updated = await client.query<{ id: string }>(
      `UPDATE sebo.orders
          SET payment_meta = sebo.orders.payment_meta || $1::jsonb
        WHERE id = $2
          AND payment_method = $3
        RETURNING id`,
      [
        JSON.stringify({
          manual_reconciliation_required: true,
          provider_amount_cents: args.amountCents,
          provider_currency: args.currency,
          provider_reference: args.providerReference,
          ...(args.meta ?? {}),
        }),
        orderId,
        args.paymentMethod,
      ],
    );
    if (!updated.rows[0]) return false;

    await client.query(
      `INSERT INTO sebo.payment_provider_records
         (order_id, provider, payment_method, event_type, direction, status,
          amount_cents, waehrung, provider_reference, idempotency_key, metadata)
       VALUES ($1,$2,$3,'payment_reconciliation','charge','reconciliation',$4,$5,$6,$7,$8::jsonb)
       ON CONFLICT (order_id, idempotency_key)
       DO UPDATE SET amount_cents = EXCLUDED.amount_cents,
                     waehrung = EXCLUDED.waehrung,
                     provider_reference = EXCLUDED.provider_reference,
                     metadata = sebo.payment_provider_records.metadata || EXCLUDED.metadata,
                     aktualisiert_am = now()`,
      [
        orderId,
        args.provider,
        args.paymentMethod,
        args.amountCents,
        args.currency,
        args.providerReference,
        `reconciliation:${args.provider}:${args.eventId}`,
        JSON.stringify(args.meta ?? {}),
      ],
    );
    return true;
  });
}

export interface StripeRefundRecordArgs {
  eventId: string;
  paymentIntent: string;
  chargeId: string;
  cumulativeRefundCents: number;
  currency: string;
  full: boolean;
}

export async function orderStripeRefundRecorden(
  orderId: string,
  args: StripeRefundRecordArgs,
): Promise<number> {
  return withTransaction(async (client) => {
    const locked = await client.query<{
      total_cents: number;
      payment_method: PaymentMethod | null;
      status: string;
    }>(
      `SELECT total_cents, payment_method, status
         FROM sebo.orders
        WHERE id = $1
        FOR UPDATE`,
      [orderId],
    );
    const order = locked.rows[0];
    if (!order || order.payment_method !== "stripe_card") {
      throw new Error("Stripe-Refund gehört zu keiner geclaimten Stripe-Order");
    }
    if (
      !Number.isSafeInteger(args.cumulativeRefundCents)
      || args.cumulativeRefundCents < 0
      || args.cumulativeRefundCents > order.total_cents
      || (args.full && args.cumulativeRefundCents !== order.total_cents)
    ) {
      throw new Error("Stripe-Refundbetrag stimmt nicht mit der Order überein");
    }

    const previous = await client.query<{ refunded_cents: number }>(
      `SELECT COALESCE(SUM(amount_cents), 0)::int AS refunded_cents
         FROM sebo.payment_provider_records
        WHERE order_id = $1
          AND provider = 'stripe'
          AND direction = 'refund'
          AND status = 'refunded'`,
      [orderId],
    );
    const previousCents = previous.rows[0]?.refunded_cents ?? 0;
    const delta = Math.max(0, args.cumulativeRefundCents - previousCents);
    const meta = JSON.stringify({
      stripe_payment_intent: args.paymentIntent,
      stripe_charge_id: args.chargeId,
      stripe_refund_event_id: args.eventId,
      cumulative_refund_cents: args.cumulativeRefundCents,
      partial_refund_cents: args.full ? undefined : args.cumulativeRefundCents,
      refunded_at: new Date().toISOString(),
    });

    if (args.full) {
      await client.query(
        `UPDATE sebo.orders
            SET status = 'refunded',
                payment_status = 'refunded',
                payment_meta = payment_meta || $1::jsonb,
                stripe_payment_intent = COALESCE(stripe_payment_intent, $2),
                aktualisiert_am = now()
          WHERE id = $3`,
        [meta, args.paymentIntent, orderId],
      );
    } else {
      await client.query(
        `UPDATE sebo.orders
            SET payment_meta = payment_meta || $1::jsonb,
                stripe_payment_intent = COALESCE(stripe_payment_intent, $2),
                aktualisiert_am = now()
          WHERE id = $3
            AND status <> 'refunded'`,
        [meta, args.paymentIntent, orderId],
      );
    }

    if (delta > 0) {
      await client.query(
        `INSERT INTO sebo.payment_provider_records
           (order_id, provider, payment_method, event_type, direction, status,
            amount_cents, waehrung, provider_reference, idempotency_key, metadata)
         VALUES ($1,'stripe','stripe_card','charge.refunded','refund','refunded',$2,$3,$4,$5,$6::jsonb)
         ON CONFLICT (order_id, idempotency_key) DO NOTHING`,
        [
          orderId,
          delta,
          args.currency,
          `${args.chargeId}:refund:${args.eventId}`,
          `refund:stripe:${args.eventId}`,
          meta,
        ],
      );
    }
    return delta;
  });
}

/** Setzt initial die gewählte Methode + ggf. Reference (für Bank/Vor-Ort). */
export async function orderSetPaymentMethod(orderId: string, args: SetMethodArgs): Promise<boolean> {
  return withTransaction(async (client) => {
    const updated = await client.query<{ total_cents: number; waehrung: string; payment_reference: string | null }>(
      `UPDATE sebo.orders
         SET payment_method     = $1,
             payment_status     = COALESCE($2, payment_status),
             payment_meta       = sebo.orders.payment_meta || COALESCE($3::jsonb, '{}'::jsonb),
             anzahlung_cents    = $4,
             payment_reference  = COALESCE($5, payment_reference)
       WHERE id = $6
         AND status = 'pending'
         AND (payment_method IS NULL OR payment_method = $1)
         AND payment_status NOT IN ('partial', 'paid', 'refunded')
       RETURNING total_cents, waehrung, payment_reference`,
      [
        args.method,
        args.status ?? null,
        args.meta ? JSON.stringify(args.meta) : null,
        args.anzahlung_cents ?? null,
        args.payment_reference ?? null,
        orderId,
      ],
    );
    const row = updated.rows[0];
    if (!row) return false;

    const amount = args.anzahlung_cents ?? row.total_cents;
    const provider = providerFrom(args.method, args.meta ?? null);
    const reference = providerReferenceFrom(args.meta ?? null, args.payment_reference ?? row.payment_reference);
    await client.query(
      `INSERT INTO sebo.payment_provider_records
         (order_id, provider, payment_method, event_type, direction, status, amount_cents, waehrung,
          provider_reference, idempotency_key, metadata)
       VALUES ($1,$2,$3,'method_selected','charge',$4,$5,$6,$7,$8,$9::jsonb)
       ON CONFLICT (order_id, idempotency_key)
       DO UPDATE SET status = EXCLUDED.status,
                     amount_cents = EXCLUDED.amount_cents,
                     provider_reference = COALESCE(EXCLUDED.provider_reference, sebo.payment_provider_records.provider_reference),
                     metadata = sebo.payment_provider_records.metadata || EXCLUDED.metadata,
                     aktualisiert_am = now()`,
      [
        orderId,
        provider,
        args.method,
        args.status ?? "pending",
        amount,
        row.waehrung,
        reference,
        `method:${args.method}`,
        JSON.stringify({ source: "orderSetPaymentMethod", ...(args.meta ?? {}) }),
      ],
    );
    return true;
  });
}

/** Update nur payment_status (z.B. nach Webhook). */
export async function orderSetPaymentStatus(
  orderId: string,
  status: PaymentStatus,
  metaPatch?: Record<string, unknown>,
): Promise<boolean> {
  return withTransaction(async (client) => {
    const updated = await client.query<{ id: string }>(
      // Nicht-refundierende Events dürfen einen parallel gesetzten terminalen
      // Refund weder beim Status noch in den Provider-Records regressieren.
      `UPDATE sebo.orders
         SET payment_status = $1::text,
             payment_meta   = sebo.orders.payment_meta || COALESCE($2::jsonb, '{}'::jsonb),
             anzahlung_bezahlt_am = CASE
               WHEN $1::text = 'partial' AND sebo.orders.anzahlung_bezahlt_am IS NULL THEN now()
               ELSE sebo.orders.anzahlung_bezahlt_am
             END
       WHERE id = $3
         AND ($1::text = 'refunded' OR status <> 'refunded')
         AND CASE $1::text
           WHEN 'refunded' THEN payment_status IN ('paid', 'partial', 'refunded')
           WHEN 'paid'     THEN payment_status IN ('unpaid', 'pending', 'failed', 'partial', 'paid')
           WHEN 'partial'  THEN payment_status IN ('unpaid', 'pending', 'partial')
           WHEN 'pending'  THEN payment_status IN ('unpaid', 'pending', 'failed')
           WHEN 'failed'   THEN payment_status IN ('unpaid', 'pending', 'failed')
           WHEN 'unpaid'   THEN payment_status = 'unpaid'
           ELSE false
         END
       RETURNING id`,
      [status, metaPatch ? JSON.stringify(metaPatch) : null, orderId],
    );
    if (!updated.rows[0]) return false;

    const order = await client.query<{
      total_cents: number;
      anzahlung_cents: number | null;
      waehrung: string;
      payment_method: string | null;
      payment_reference: string | null;
      payment_meta: Record<string, unknown> | null;
    }>(
      `SELECT total_cents, anzahlung_cents, waehrung, payment_method, payment_reference, payment_meta
       FROM sebo.orders WHERE id = $1`,
      [orderId],
    );
    const row = order.rows[0];
    const mergedMeta = { ...(row?.payment_meta ?? {}), ...(metaPatch ?? {}) };
    const method = row?.payment_method ?? null;
    const amount = status === "partial" ? (row?.anzahlung_cents ?? 0) : (row?.total_cents ?? 0);
    const provider = providerFrom(method, mergedMeta);
    const reference = providerReferenceFrom(mergedMeta, row?.payment_reference ?? null);
    const eventRef = reference ?? status;

    await client.query(
      `INSERT INTO sebo.payment_provider_records
         (order_id, provider, payment_method, event_type, direction, status, amount_cents, waehrung,
          provider_reference, idempotency_key, metadata)
       VALUES ($1,$2,$3,'status_update','charge',$4,$5,$6,$7,$8,$9::jsonb)
       ON CONFLICT (order_id, idempotency_key)
       DO UPDATE SET status = EXCLUDED.status,
                     amount_cents = EXCLUDED.amount_cents,
                     provider_reference = COALESCE(EXCLUDED.provider_reference, sebo.payment_provider_records.provider_reference),
                     metadata = sebo.payment_provider_records.metadata || EXCLUDED.metadata,
                     aktualisiert_am = now()`,
      [
        orderId,
        provider,
        method,
        status,
        amount,
        row?.waehrung ?? "KZT",
        reference,
        `status:${status}:${eventRef}`,
        JSON.stringify({ source: "orderSetPaymentStatus", ...(metaPatch ?? {}) }),
      ],
    );
    return true;
  });
}

/** Lookup nach Payment-Reference (für Admin „Banküberweisung erhalten"-Flow). */
export async function orderByPaymentReference(reference: string): Promise<{ id: string; order_number: number; total_cents: number; payment_status: PaymentStatus } | null> {
  const r = await query<{
    id: string;
    order_number: number;
    total_cents: number;
    payment_status: PaymentStatus;
  }>(
    `SELECT id, order_number, total_cents, payment_status
     FROM sebo.orders
     WHERE payment_reference = $1
     LIMIT 1`,
    [reference],
  );
  return r.rows[0] ?? null;
}
