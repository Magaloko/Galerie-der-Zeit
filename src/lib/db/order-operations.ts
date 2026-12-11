import { query } from "./index";

export type OrderOperationSeverity = "info" | "warn" | "critical";

export interface OrderOperationRow {
  operation_id: string;
  queue: string;
  severity: OrderOperationSeverity;
  priority: number;
  operation_type: string;
  status: string;
  order_id: string | null;
  order_number: number | null;
  customer_email: string | null;
  customer_name: string | null;
  amount_cents: number | null;
  waehrung: string | null;
  provider: string | null;
  sales_channel_name: string | null;
  shipping_option_name: string | null;
  title: string;
  detail: string | null;
  primary_action: string;
  created_at: string;
  due_at: string | null;
}

export interface OrderOperationsSummary {
  total_open: number;
  critical_count: number;
  warn_count: number;
  payment_count: number;
  fulfillment_count: number;
  post_order_count: number;
  webhook_count: number;
  oldest_due_at: string | null;
}

export interface OrderOperationFilters {
  queue?: string;
  severity?: string;
  status?: string;
  q?: string;
  limit?: number;
}

function clean(value: string | undefined): string | undefined {
  const v = value?.trim();
  return v ? v : undefined;
}

export async function orderOperationsSummary(): Promise<OrderOperationsSummary> {
  const r = await query<OrderOperationsSummary>(`
    SELECT
      COUNT(*)::int AS total_open,
      COUNT(*) FILTER (WHERE severity = 'critical')::int AS critical_count,
      COUNT(*) FILTER (WHERE severity = 'warn')::int AS warn_count,
      COUNT(*) FILTER (WHERE queue = 'payment')::int AS payment_count,
      COUNT(*) FILTER (WHERE queue = 'fulfillment')::int AS fulfillment_count,
      COUNT(*) FILTER (WHERE queue IN ('return','refund','restock','exchange','claim','tracking'))::int AS post_order_count,
      COUNT(*) FILTER (WHERE queue = 'webhook')::int AS webhook_count,
      MIN(due_at)::text AS oldest_due_at
    FROM sebo.order_operations_cockpit
  `);
  return r.rows[0] ?? {
    total_open: 0,
    critical_count: 0,
    warn_count: 0,
    payment_count: 0,
    fulfillment_count: 0,
    post_order_count: 0,
    webhook_count: 0,
    oldest_due_at: null,
  };
}

export async function orderOperationsListe(filters: OrderOperationFilters = {}): Promise<OrderOperationRow[]> {
  const where: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  const queue = clean(filters.queue);
  const severity = clean(filters.severity);
  const status = clean(filters.status);
  const q = clean(filters.q);

  if (queue && queue !== "all") {
    where.push(`ooc.queue = $${idx++}`);
    values.push(queue);
  }
  if (severity && severity !== "all") {
    where.push(`ooc.severity = $${idx++}`);
    values.push(severity);
  }
  if (status && status !== "all") {
    where.push(`ooc.status = $${idx++}`);
    values.push(status);
  }
  if (q) {
    where.push(`(
      ooc.title ILIKE $${idx}
      OR ooc.detail ILIKE $${idx}
      OR ooc.primary_action ILIKE $${idx}
      OR ooc.queue ILIKE $${idx}
      OR ooc.operation_type ILIKE $${idx}
      OR ooc.status ILIKE $${idx}
      OR ooc.provider ILIKE $${idx}
      OR ooc.customer_email ILIKE $${idx}
      OR ooc.customer_name ILIKE $${idx}
      OR ooc.order_number::text ILIKE $${idx}
    )`);
    values.push(`%${q}%`);
    idx++;
  }

  const limit = Math.min(Math.max(filters.limit ?? 120, 20), 300);
  values.push(limit);
  const sqlWhere = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const r = await query<OrderOperationRow>(
    `SELECT operation_id, queue,
            CASE WHEN severity IN ('info','warn','critical') THEN severity ELSE 'info' END AS severity,
            priority, operation_type, status, order_id, order_number,
            customer_email, customer_name, amount_cents, waehrung, provider,
            sales_channel_name, shipping_option_name, title, detail,
            primary_action, created_at::text, due_at::text
     FROM sebo.order_operations_cockpit ooc
     ${sqlWhere}
     ORDER BY priority DESC, due_at ASC NULLS LAST, created_at ASC
     LIMIT $${idx}`,
    values,
  );
  return r.rows;
}
