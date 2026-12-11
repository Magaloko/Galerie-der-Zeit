import { query } from "./index";

export function webhookEventAntwortStatus(istVerarbeitet: boolean): 200 | 503 {
  return istVerarbeitet ? 200 : 503;
}

/* ──────────────────────────────────────────────────────────────────────────
 * Webhook-Idempotenz-Ledger (sebo.webhook_events)
 *
 * Pattern für ALLE Provider-Webhooks (Stripe/Kaspi/Telegram):
 *
 *   const isFresh = await webhookEventReserve("stripe", event.id, event.type, payload);
 *   if (!isFresh) {
 *     // Duplicate-Retry → keine Side-Effects nochmal auslösen
 *     return NextResponse.json({ received: true, duplicate: true });
 *   }
 *   // … Side-Effects (E-Mail, Status-Update, Restock, etc.) …
 *
 * Atomar: INSERT ... ON CONFLICT DO NOTHING. Rowcount=1 → frisch, rowcount=0
 * → war schon da. Race-safe selbst bei zwei parallelen Webhook-Workern.
 *
 * Best-effort orderId-Backfill: wenn beim Initial-Reserve order_id noch
 * unbekannt war (z.B. Stripe-Webhook löst Order-Lookup erst nach Verify aus),
 * kann via webhookEventLinkOrder(...) nachträglich verknüpft werden.
 * ────────────────────────────────────────────────────────────────────────── */

export type WebhookProvider = "stripe" | "kaspi" | "telegram" | "paypal" | "crypto_nowpayments";

/**
 * Reserviert einen Idempotenz-Slot für ein Webhook-Event.
 *
 * @returns `true` wenn das Event ZUM ERSTEN MAL verarbeitet wird (Caller soll
 *          Side-Effects ausführen). `false` wenn das Event bereits verarbeitet
 *          wurde — Caller soll sofort 200 OK zurückgeben ohne Effects.
 */
export async function webhookEventReserve(
  provider:  WebhookProvider,
  eventId:   string,
  eventType: string | null,
  payload:   unknown,
): Promise<string | null> {
  try {
    // Zwei-Phasen-Idempotenz mit gefencetem Lease. Jeder Insert/Reclaim erhält
    // einen neuen Owner-Token; veraltete Worker können danach weder verknüpfen
    // noch finalisieren.
    const r = await query<{ lease_token: string }>(
      `INSERT INTO sebo.webhook_events (
         provider, event_id, event_type, payload, status, lease_token, lease_expires_at
       )
       VALUES ($1, $2, $3, $4::jsonb, 'processing', gen_random_uuid(), now() + interval '5 minutes')
       ON CONFLICT (provider, event_id) DO UPDATE
         SET status = 'processing',
             processed_am = now(),
             event_type = EXCLUDED.event_type,
             payload = EXCLUDED.payload,
             lease_token = gen_random_uuid(),
             lease_expires_at = now() + interval '5 minutes'
         WHERE sebo.webhook_events.status = 'failed'
            OR (
              sebo.webhook_events.status = 'processing'
              AND sebo.webhook_events.lease_expires_at < now()
            )
       RETURNING lease_token`,
      [provider, eventId, eventType, JSON.stringify(payload ?? {})],
    );
    return r.rows[0]?.lease_token ?? null;
  } catch (err) {
    // FAIL-CLOSED: bei DB-Ausfall NICHT blind fortfahren. Wir werfen →
    // Caller antwortet 503 → Stripe/Kaspi retryen das Event später (Tage).
    // Zahlung geht NICHT verloren UND wird nicht doppelt verarbeitet
    // (keine doppelten Mails / Coupon-Verbuchungen / Status-Updates).
    console.error("[webhookEventReserve] DB-Fehler — fail-closed (503 + Retry):", err);
    throw new WebhookLedgerError(err instanceof Error ? err.message : String(err));
  }
}

/**
 * Strikte Einmal-Reservierung für Side-Effects, die bei einem Provider-Retry
 * niemals parallel wiederholt werden dürfen (z.B. Produkt aus Telegram-Foto).
 * Anders als `webhookEventReserve` reclaimt diese Variante keinen bereits
 * laufenden Slot.
 */
export async function webhookEventReserveOnce(
  provider:  WebhookProvider,
  eventId:   string,
  eventType: string | null,
  payload:   unknown,
): Promise<boolean> {
  try {
    const r = await query(
      `INSERT INTO sebo.webhook_events (provider, event_id, event_type, payload, status)
       VALUES ($1, $2, $3, $4::jsonb, 'processing')
       ON CONFLICT (provider, event_id) DO NOTHING
       RETURNING provider`,
      [provider, eventId, eventType, JSON.stringify(payload ?? {})],
    );
    return (r.rowCount ?? 0) > 0;
  } catch (err) {
    console.error("[webhookEventReserveOnce] DB-Fehler — fail-closed:", err);
    throw new WebhookLedgerError(err instanceof Error ? err.message : String(err));
  }
}

/** Idempotenz-Ledger nicht erreichbar → Caller soll 503 + Provider-Retry. */
export class WebhookLedgerError extends Error {
  constructor(msg: string) { super(msg); this.name = "WebhookLedgerError"; }
}

/**
 * Markiert ein Event als final verarbeitet (status='processed'). NACH allen
 * Side-Effects (Status-Update, Mail, Coupon) aufrufen. Erst danach gilt ein
 * Provider-Retry als Duplikat und wird übersprungen — vorher (status=
 * 'processing') darf erneut verarbeitet werden (Crash-Recovery).
 */
export async function webhookEventMarkProcessed(
  provider: WebhookProvider,
  eventId:  string,
  leaseToken?: string,
): Promise<void> {
  const result = await query<{ event_id: string }>(
    `UPDATE sebo.webhook_events
       SET status = 'processed', processed_am = now(), lease_expires_at = null
     WHERE provider = $1
       AND event_id = $2
       AND status = 'processing'
       AND (
         ($3::uuid IS NOT NULL AND lease_token = $3::uuid)
         OR ($3::uuid IS NULL AND lease_token IS NULL)
       )
     RETURNING event_id`,
    [provider, eventId, leaseToken ?? null],
  );
  if (result.rowCount !== 1) {
    throw new WebhookLedgerError(
      `Webhook-Event ${provider}/${eventId} wurde wegen ungültigem Lease nicht finalisiert`,
    );
  }
}

export async function webhookEventIstVerarbeitet(
  provider: WebhookProvider,
  eventId: string,
): Promise<boolean> {
  const result = await query<{ processed: boolean }>(
    `SELECT (status = 'processed') AS processed
       FROM sebo.webhook_events
      WHERE provider = $1 AND event_id = $2`,
    [provider, eventId],
  );
  return result.rows[0]?.processed === true;
}

/** Gibt eine fehlgeschlagene strikte Reservierung für einen Provider-Retry frei. */
export async function webhookEventRelease(
  provider: WebhookProvider,
  eventId:  string,
): Promise<void> {
  await query(
    `DELETE FROM sebo.webhook_events
      WHERE provider = $1 AND event_id = $2 AND status = 'processing'`,
    [provider, eventId],
  ).catch(err => console.warn("[webhookEventRelease]", err));
}

/**
 * Optional: nachträglich die order_id zum Event verknüpfen (für Audits).
 */
export async function webhookEventLinkOrder(
  provider: WebhookProvider,
  eventId:  string,
  orderId:  string,
  leaseToken: string,
): Promise<void> {
  const result = await query(
    `UPDATE sebo.webhook_events SET order_id = $3
     WHERE provider = $1
       AND event_id = $2
       AND status = 'processing'
       AND lease_token = $4::uuid`,
    [provider, eventId, orderId, leaseToken],
  );
  if (result.rowCount !== 1) {
    throw new WebhookLedgerError(
      `Webhook-Event ${provider}/${eventId} konnte wegen ungültigem Lease nicht verknüpft werden`,
    );
  }
}
