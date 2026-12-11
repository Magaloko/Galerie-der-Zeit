import { query } from "./index";

export type OrderTimelineKind =
  | "order"
  | "payment"
  | "fulfillment"
  | "return"
  | "restock"
  | "refund"
  | "exchange"
  | "claim"
  | "audit";

export interface OrderTimelineEntry {
  id: string;
  kind: OrderTimelineKind;
  ts: string;
  title: string;
  detail: string | null;
  actor: string | null;
  severity: "info" | "warn" | "critical";
  amount_cents: number | null;
  currency: string | null;
  ref_id: string | null;
}

function metaDetail(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const entries = Object.entries(metadata as Record<string, unknown>)
    .filter(([key]) => !/secret|token|password|credential|key/i.test(key))
    .slice(0, 4)
    .map(([key, value]) => `${key}: ${formatMetaValue(value)}`);
  return entries.length > 0 ? entries.join(" · ") : null;
}

function formatMetaValue(value: unknown): string {
  if (value == null) return "—";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return `${value.length} items`;
  return "object";
}

function severity(value: string | null | undefined): OrderTimelineEntry["severity"] {
  return value === "warn" || value === "critical" ? value : "info";
}

export async function orderTimeline(orderId: string): Promise<OrderTimelineEntry[]> {
  const [order, paymentProviderRecords, fulfillments, returns, refunds, restocks, exchanges, claims, adjustments, taxLines, audit] = await Promise.all([
    query<{
      id: string;
      status: string;
      payment_status: string | null;
      total_cents: number;
      waehrung: string;
      erstellt_am: string;
      bezahlt_am: string | null;
      versendet_am: string | null;
      storniert_am: string | null;
      storniert_grund: string | null;
    }>(
      `SELECT id, status, payment_status, total_cents, waehrung,
              erstellt_am::text, bezahlt_am::text, versendet_am::text, storniert_am::text, storniert_grund
       FROM sebo.orders
       WHERE id = $1`,
      [orderId],
    ),
    query<{
      id: string;
      provider: string;
      payment_method: string | null;
      event_type: string;
      direction: "charge" | "refund" | "adjustment";
      status: string;
      amount_cents: number;
      waehrung: string;
      provider_reference: string | null;
      erstellt_am: string;
    }>(
      `SELECT id, provider, payment_method, event_type, direction, status, amount_cents, waehrung,
              provider_reference, erstellt_am::text
       FROM sebo.payment_provider_records
       WHERE order_id = $1
       ORDER BY erstellt_am DESC`,
      [orderId],
    ),
    query<{
      id: string;
      status: string;
      provider: string;
      tracking_nummer: string | null;
      fulfilled_at: string;
      shipped_at: string | null;
      total_quantity: number;
    }>(
      `SELECT f.id, f.status, f.provider, f.tracking_nummer,
              f.fulfilled_at::text, f.shipped_at::text,
              COALESCE(SUM(fi.quantity), 0)::int AS total_quantity
       FROM sebo.fulfillments f
       LEFT JOIN sebo.fulfillment_items fi ON fi.fulfillment_id = f.id
       WHERE f.order_id = $1
       GROUP BY f.id
       ORDER BY f.erstellt_am DESC`,
      [orderId],
    ),
    query<{
      id: string;
      status: string;
      reason: string | null;
      refund_cents: number;
      erstellt_am: string;
      received_at: string | null;
      refunded_at: string | null;
      restocked_at: string | null;
      total_quantity: number;
    }>(
      `SELECT rr.id, rr.status, rr.reason, rr.refund_cents, rr.erstellt_am::text,
              rr.received_at::text, rr.refunded_at::text, rr.restocked_at::text,
              COALESCE((SELECT SUM(quantity)::int FROM sebo.return_request_items ri WHERE ri.return_request_id = rr.id), 0)::int AS total_quantity
       FROM sebo.return_requests rr
       WHERE rr.order_id = $1
       ORDER BY rr.erstellt_am DESC`,
      [orderId],
    ),
    query<{
      id: string;
      return_request_id: string | null;
      provider: string;
      amount_cents: number;
      waehrung: string;
      provider_reference: string | null;
      reason: string | null;
      erstellt_am: string;
    }>(
      `SELECT id, return_request_id, provider, amount_cents, waehrung, provider_reference, reason, erstellt_am::text
       FROM sebo.refund_records
       WHERE order_id = $1
       ORDER BY erstellt_am DESC`,
      [orderId],
    ),
    query<{
      id: string;
      return_request_id: string | null;
      total_quantity: number;
      reason: string | null;
      erstellt_am: string;
    }>(
      `SELECT id, return_request_id, total_quantity, reason, erstellt_am::text
       FROM sebo.restock_records
       WHERE order_id = $1
       ORDER BY erstellt_am DESC`,
      [orderId],
    ),
    query<{
      id: string;
      status: string;
      reason: string | null;
      requested_replacement: string | null;
      tracking_nummer: string | null;
      erstellt_am: string;
      approved_at: string | null;
      shipped_at: string | null;
      completed_at: string | null;
    }>(
      `SELECT id, status, reason, requested_replacement, tracking_nummer,
              erstellt_am::text, approved_at::text, shipped_at::text, completed_at::text
       FROM sebo.exchange_requests
       WHERE order_id = $1
       ORDER BY erstellt_am DESC`,
      [orderId],
    ),
    query<{
      id: string;
      status: string;
      claim_type: string;
      description: string | null;
      resolution: string | null;
      compensation_cents: number;
      erstellt_am: string;
      accepted_at: string | null;
      closed_at: string | null;
    }>(
      `SELECT id, status, claim_type, description, resolution, compensation_cents,
              erstellt_am::text, accepted_at::text, closed_at::text
       FROM sebo.claim_requests
       WHERE order_id = $1
       ORDER BY erstellt_am DESC`,
      [orderId],
    ),
    query<{
      id: string;
      type: string;
      code: string | null;
      description: string | null;
      amount_cents: number;
      waehrung: string;
      source: string;
      erstellt_am: string;
    }>(
      `SELECT id, type, code, description, amount_cents, waehrung, source, erstellt_am::text
       FROM sebo.order_adjustments
       WHERE order_id = $1
       ORDER BY erstellt_am DESC`,
      [orderId],
    ),
    query<{
      id: string;
      title: string;
      rate: number;
      amount_cents: number;
      taxable_cents: number;
      waehrung: string;
      erstellt_am: string;
    }>(
      `SELECT id, title, rate::float AS rate, amount_cents, taxable_cents, waehrung, erstellt_am::text
       FROM sebo.order_tax_lines
       WHERE order_id = $1
       ORDER BY erstellt_am DESC`,
      [orderId],
    ),
    query<{
      id: string;
      action: string;
      actor_email: string | null;
      actor_type: string | null;
      metadata: unknown;
      severity: string | null;
      erstellt_am: string;
    }>(
      `SELECT COALESCE(id::text, md5(action || COALESCE(resource_id,'') || erstellt_am::text)) AS id,
              action, actor_email, actor_type, metadata, severity, erstellt_am::text
       FROM sebo.audit_log
       WHERE resource_type = 'order' AND resource_id = $1
       ORDER BY erstellt_am DESC
       LIMIT 50`,
      [orderId],
    ),
  ]);

  const events: OrderTimelineEntry[] = [];
  const o = order.rows[0];
  if (o) {
    events.push({
      id: `order-created-${o.id}`,
      kind: "order",
      ts: o.erstellt_am,
      title: "Order erstellt",
      detail: `Status: ${o.status}`,
      actor: "system",
      severity: "info",
      amount_cents: o.total_cents,
      currency: o.waehrung,
      ref_id: o.id,
    });
    if (o.bezahlt_am) {
      events.push({ id: `order-paid-${o.id}`, kind: "payment", ts: o.bezahlt_am, title: "Zahlung bestätigt", detail: `Payment Status: ${o.payment_status ?? "paid"}`, actor: "system", severity: "info", amount_cents: o.total_cents, currency: o.waehrung, ref_id: o.id });
    }
    if (o.versendet_am) {
      events.push({ id: `order-shipped-${o.id}`, kind: "fulfillment", ts: o.versendet_am, title: "Order versendet", detail: "Tracking/Fulfillment gesetzt", actor: "system", severity: "info", amount_cents: null, currency: null, ref_id: o.id });
    }
    if (o.storniert_am) {
      events.push({ id: `order-cancelled-${o.id}`, kind: "order", ts: o.storniert_am, title: "Order storniert", detail: o.storniert_grund, actor: "system", severity: "critical", amount_cents: null, currency: null, ref_id: o.id });
    }
  }

  for (const f of fulfillments.rows) {
    events.push({ id: `fulfillment-${f.id}`, kind: "fulfillment", ts: f.shipped_at ?? f.fulfilled_at, title: `Fulfillment ${f.status}`, detail: `${f.provider} · Qty ${f.total_quantity}${f.tracking_nummer ? ` · ${f.tracking_nummer}` : ""}`, actor: "admin", severity: "info", amount_cents: null, currency: null, ref_id: f.id });
  }

  for (const payment of paymentProviderRecords.rows) {
    events.push({
      id: `payment-provider-${payment.id}`,
      kind: payment.direction === "refund" ? "refund" : "payment",
      ts: payment.erstellt_am,
      title: `${payment.provider} · ${payment.event_type} · ${payment.status}`,
      detail: `${payment.payment_method ?? "manual"}${payment.provider_reference ? ` · ${payment.provider_reference}` : ""}`,
      actor: "system",
      severity: payment.status === "failed" || payment.status === "cancelled" ? "warn" : "info",
      amount_cents: payment.amount_cents,
      currency: payment.waehrung,
      ref_id: payment.id,
    });
  }

  for (const r of returns.rows) {
    events.push({ id: `return-${r.id}`, kind: "return", ts: r.erstellt_am, title: `Return ${r.status}`, detail: `Qty ${r.total_quantity}${r.reason ? ` · ${r.reason}` : ""}`, actor: "admin", severity: "info", amount_cents: r.refund_cents || null, currency: o?.waehrung ?? null, ref_id: r.id });
    if (r.received_at) events.push({ id: `return-received-${r.id}`, kind: "return", ts: r.received_at, title: "Return received", detail: `Qty ${r.total_quantity}`, actor: "admin", severity: "info", amount_cents: null, currency: null, ref_id: r.id });
    if (r.restocked_at) events.push({ id: `return-restocked-${r.id}`, kind: "restock", ts: r.restocked_at, title: "Return restocked", detail: `Qty ${r.total_quantity}`, actor: "admin", severity: "info", amount_cents: null, currency: null, ref_id: r.id });
    if (r.refunded_at) events.push({ id: `return-refunded-${r.id}`, kind: "refund", ts: r.refunded_at, title: "Return refunded", detail: "Refund lifecycle abgeschlossen", actor: "admin", severity: "info", amount_cents: r.refund_cents || null, currency: o?.waehrung ?? null, ref_id: r.id });
  }

  for (const refund of refunds.rows) {
    events.push({ id: `refund-${refund.id}`, kind: "refund", ts: refund.erstellt_am, title: `Refund Record · ${refund.provider}`, detail: `${refund.reason ?? "manual record"}${refund.provider_reference ? ` · ${refund.provider_reference}` : ""}`, actor: "admin", severity: "info", amount_cents: refund.amount_cents, currency: refund.waehrung, ref_id: refund.id });
  }

  for (const restock of restocks.rows) {
    events.push({ id: `restock-${restock.id}`, kind: "restock", ts: restock.erstellt_am, title: "Restock Record", detail: `Qty ${restock.total_quantity}${restock.reason ? ` · ${restock.reason}` : ""}`, actor: "admin", severity: "info", amount_cents: null, currency: null, ref_id: restock.id });
  }

  for (const ex of exchanges.rows) {
    events.push({ id: `exchange-${ex.id}`, kind: "exchange", ts: ex.erstellt_am, title: `Exchange ${ex.status}`, detail: `${ex.requested_replacement ?? "replacement requested"}${ex.reason ? ` · ${ex.reason}` : ""}`, actor: "admin", severity: "info", amount_cents: null, currency: null, ref_id: ex.id });
    if (ex.approved_at) events.push({ id: `exchange-approved-${ex.id}`, kind: "exchange", ts: ex.approved_at, title: "Exchange approved", detail: ex.requested_replacement, actor: "admin", severity: "info", amount_cents: null, currency: null, ref_id: ex.id });
    if (ex.shipped_at) events.push({ id: `exchange-shipped-${ex.id}`, kind: "exchange", ts: ex.shipped_at, title: "Exchange shipped", detail: ex.tracking_nummer, actor: "admin", severity: "info", amount_cents: null, currency: null, ref_id: ex.id });
    if (ex.completed_at) events.push({ id: `exchange-completed-${ex.id}`, kind: "exchange", ts: ex.completed_at, title: "Exchange completed", detail: ex.tracking_nummer, actor: "admin", severity: "info", amount_cents: null, currency: null, ref_id: ex.id });
  }

  for (const claim of claims.rows) {
    events.push({ id: `claim-${claim.id}`, kind: "claim", ts: claim.erstellt_am, title: `Claim ${claim.claim_type} · ${claim.status}`, detail: claim.description, actor: "admin", severity: claim.status === "rejected" ? "warn" : "info", amount_cents: claim.compensation_cents || null, currency: o?.waehrung ?? null, ref_id: claim.id });
    if (claim.accepted_at) events.push({ id: `claim-accepted-${claim.id}`, kind: "claim", ts: claim.accepted_at, title: "Claim accepted", detail: claim.resolution, actor: "admin", severity: "info", amount_cents: claim.compensation_cents || null, currency: o?.waehrung ?? null, ref_id: claim.id });
    if (claim.closed_at) events.push({ id: `claim-closed-${claim.id}`, kind: "claim", ts: claim.closed_at, title: "Claim closed", detail: claim.resolution, actor: "admin", severity: "info", amount_cents: claim.compensation_cents || null, currency: o?.waehrung ?? null, ref_id: claim.id });
  }

  for (const adj of adjustments.rows) {
    events.push({
      id: `adjustment-${adj.id}`,
      kind: "payment",
      ts: adj.erstellt_am,
      title: `Promotion adjustment${adj.code ? ` · ${adj.code}` : ""}`,
      detail: `${adj.description ?? adj.type} · ${adj.source}`,
      actor: "system",
      severity: "info",
      amount_cents: adj.amount_cents,
      currency: adj.waehrung,
      ref_id: adj.id,
    });
  }

  for (const tax of taxLines.rows) {
    events.push({
      id: `tax-${tax.id}`,
      kind: "payment",
      ts: tax.erstellt_am,
      title: `Tax line · ${tax.title}`,
      detail: `${tax.rate}% · taxable ${tax.taxable_cents}`,
      actor: "system",
      severity: "info",
      amount_cents: tax.amount_cents,
      currency: tax.waehrung,
      ref_id: tax.id,
    });
  }

  for (const a of audit.rows) {
    events.push({ id: `audit-${a.id}`, kind: "audit", ts: a.erstellt_am, title: a.action, detail: metaDetail(a.metadata), actor: a.actor_email ?? a.actor_type ?? "admin", severity: severity(a.severity), amount_cents: null, currency: null, ref_id: a.id });
  }

  return events.sort((a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime());
}
