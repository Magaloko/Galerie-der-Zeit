import { query } from "./index";

export type FailurePlaybookSeverity = "info" | "warn" | "critical";

export interface FailurePlaybookRow {
  failure_id: string;
  event_kind: string;
  event_type: string;
  status: string;
  severity: FailurePlaybookSeverity;
  provider: string | null;
  order_id: string | null;
  order_number: number | null;
  ref_id: string | null;
  amount_cents: number | null;
  waehrung: string | null;
  resolution_status: string;
  resolution_note: string | null;
  retry_count: number;
  last_retry_requested_at: string | null;
  created_at: string;
  due_at: string | null;
  playbook_key: string | null;
  playbook_title: string;
  playbook_summary: string;
  playbook_steps: string[];
  recommended_action: string;
}

export interface FailurePlaybookSummary {
  total_open: number;
  critical_count: number;
  warn_count: number;
  webhook_count: number;
  payment_count: number;
  retry_requested_count: number;
  oldest_due_at: string | null;
}

export interface FailurePlaybookFilters {
  kind?: string;
  provider?: string;
  status?: string;
  severity?: string;
  q?: string;
  limit?: number;
}

function clean(value: string | undefined): string | undefined {
  const v = value?.trim();
  return v ? v : undefined;
}

function normalizeSteps(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      return value ? [value] : [];
    }
  }
  return [];
}

export async function failurePlaybookSummary(): Promise<FailurePlaybookSummary> {
  const r = await query<FailurePlaybookSummary>(`
    SELECT
      COUNT(*)::int AS total_open,
      COUNT(*) FILTER (WHERE severity = 'critical')::int AS critical_count,
      COUNT(*) FILTER (WHERE severity = 'warn')::int AS warn_count,
      COUNT(*) FILTER (WHERE event_kind = 'webhook')::int AS webhook_count,
      COUNT(*) FILTER (WHERE event_kind = 'payment')::int AS payment_count,
      COUNT(*) FILTER (WHERE resolution_status = 'retry_requested')::int AS retry_requested_count,
      MIN(due_at)::text AS oldest_due_at
    FROM sebo.commerce_failure_playbook_queue
  `);
  return r.rows[0] ?? {
    total_open: 0,
    critical_count: 0,
    warn_count: 0,
    webhook_count: 0,
    payment_count: 0,
    retry_requested_count: 0,
    oldest_due_at: null,
  };
}

export async function failurePlaybooksListe(filters: FailurePlaybookFilters = {}): Promise<FailurePlaybookRow[]> {
  const where: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  const kind = clean(filters.kind);
  const provider = clean(filters.provider);
  const status = clean(filters.status);
  const severity = clean(filters.severity);
  const q = clean(filters.q);

  if (kind && kind !== "all") {
    where.push(`fp.event_kind = $${idx++}`);
    values.push(kind);
  }
  if (provider && provider !== "all") {
    where.push(`fp.provider = $${idx++}`);
    values.push(provider);
  }
  if (status && status !== "all") {
    where.push(`fp.status = $${idx++}`);
    values.push(status);
  }
  if (severity && severity !== "all") {
    where.push(`fp.severity = $${idx++}`);
    values.push(severity);
  }
  if (q) {
    where.push(`(
      fp.failure_id ILIKE $${idx}
      OR fp.event_type ILIKE $${idx}
      OR fp.status ILIKE $${idx}
      OR fp.provider ILIKE $${idx}
      OR fp.ref_id ILIKE $${idx}
      OR fp.playbook_title ILIKE $${idx}
      OR fp.playbook_summary ILIKE $${idx}
      OR fp.recommended_action ILIKE $${idx}
      OR fp.order_number::text ILIKE $${idx}
    )`);
    values.push(`%${q}%`);
    idx++;
  }

  const limit = Math.min(Math.max(filters.limit ?? 120, 20), 300);
  values.push(limit);
  const sqlWhere = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const r = await query<Omit<FailurePlaybookRow, "playbook_steps"> & { playbook_steps: unknown }>(
    `SELECT failure_id, event_kind, event_type, status,
            CASE WHEN severity IN ('info','warn','critical') THEN severity ELSE 'warn' END AS severity,
            provider, order_id, order_number, ref_id, amount_cents, waehrung,
            resolution_status, resolution_note, retry_count,
            last_retry_requested_at::text, created_at::text, due_at::text,
            playbook_key, playbook_title, playbook_summary, playbook_steps,
            recommended_action
     FROM sebo.commerce_failure_playbook_queue fp
     ${sqlWhere}
     ORDER BY CASE severity WHEN 'critical' THEN 0 WHEN 'warn' THEN 1 ELSE 2 END,
              due_at ASC NULLS LAST,
              created_at ASC
     LIMIT $${idx}`,
    values,
  );
  return r.rows.map(row => ({ ...row, playbook_steps: normalizeSteps(row.playbook_steps) }));
}
