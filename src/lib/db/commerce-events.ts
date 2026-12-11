import { query } from "./index";

export type CommerceEventSeverity = "info" | "warn" | "critical";

export interface CommerceEventRow {
  event_id: string;
  event_kind: string;
  event_type: string;
  status: string;
  severity: CommerceEventSeverity;
  order_id: string | null;
  order_number: number | null;
  ref_id: string | null;
  provider: string | null;
  actor: string | null;
  amount_cents: number | null;
  waehrung: string | null;
  title: string;
  detail: string | null;
  created_at: string;
}

export interface CommerceEventSummary {
  last_24h: number;
  last_7d: number;
  warn_count: number;
  critical_count: number;
  open_webhooks: number;
  failed_payments: number;
  latest_event_at: string | null;
}

export interface CommerceEventFilters {
  kind?: string;
  severity?: string;
  status?: string;
  q?: string;
  limit?: number;
}

function clean(value: string | undefined): string | undefined {
  const v = value?.trim();
  return v ? v : undefined;
}

export async function commerceEventSummary(): Promise<CommerceEventSummary> {
  const r = await query<CommerceEventSummary>(`
    SELECT
      COUNT(*) FILTER (WHERE created_at >= now() - interval '24 hours')::int AS last_24h,
      COUNT(*) FILTER (WHERE created_at >= now() - interval '7 days')::int AS last_7d,
      COUNT(*) FILTER (WHERE severity = 'warn')::int AS warn_count,
      COUNT(*) FILTER (WHERE severity = 'critical')::int AS critical_count,
      COUNT(*) FILTER (WHERE event_kind = 'webhook' AND status = 'processing')::int AS open_webhooks,
      COUNT(*) FILTER (WHERE event_kind = 'payment' AND status IN ('failed','cancelled'))::int AS failed_payments,
      MAX(created_at)::text AS latest_event_at
    FROM sebo.commerce_event_stream
    WHERE created_at >= now() - interval '30 days'
  `);
  return r.rows[0] ?? { last_24h: 0, last_7d: 0, warn_count: 0, critical_count: 0, open_webhooks: 0, failed_payments: 0, latest_event_at: null };
}

export async function commerceEventsListe(filters: CommerceEventFilters = {}): Promise<CommerceEventRow[]> {
  const where: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  const kind = clean(filters.kind);
  const severity = clean(filters.severity);
  const status = clean(filters.status);
  const q = clean(filters.q);

  if (kind && kind !== "all") {
    where.push(`ces.event_kind = $${idx++}`);
    values.push(kind);
  }
  if (severity && severity !== "all") {
    where.push(`ces.severity = $${idx++}`);
    values.push(severity);
  }
  if (status && status !== "all") {
    where.push(`ces.status = $${idx++}`);
    values.push(status);
  }
  if (q) {
    where.push(`(
      ces.title ILIKE $${idx}
      OR ces.detail ILIKE $${idx}
      OR ces.event_type ILIKE $${idx}
      OR ces.status ILIKE $${idx}
      OR ces.provider ILIKE $${idx}
      OR ces.ref_id ILIKE $${idx}
      OR o.order_number::text ILIKE $${idx}
    )`);
    values.push(`%${q}%`);
    idx++;
  }

  const limit = Math.min(Math.max(filters.limit ?? 120, 20), 300);
  values.push(limit);
  const sqlWhere = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const r = await query<CommerceEventRow>(
    `SELECT ces.event_id, ces.event_kind, ces.event_type, ces.status,
            CASE WHEN ces.severity IN ('info','warn','critical') THEN ces.severity ELSE 'info' END AS severity,
            ces.order_id, o.order_number, ces.ref_id, ces.provider, ces.actor,
            ces.amount_cents, ces.waehrung, ces.title, ces.detail, ces.created_at::text
     FROM sebo.commerce_event_stream ces
     LEFT JOIN sebo.orders o ON o.id = ces.order_id
     ${sqlWhere}
     ORDER BY ces.created_at DESC
     LIMIT $${idx}`,
    values,
  );
  return r.rows;
}
