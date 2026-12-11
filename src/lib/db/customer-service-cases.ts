import { query, withTransaction } from "./index";
import { istPlatzhalterEmail } from "@/lib/utils/email";
import { sendMessage } from "@/lib/telegram/client";

export type SupportCasePriority = "low" | "normal" | "high" | "urgent";
export type SupportCaseStatus = "open" | "pending" | "waiting_customer" | "resolved" | "closed" | "cancelled";

export interface CustomerServiceCaseRow {
  inbox_id: string;
  case_id: string | null;
  persisted: boolean;
  case_number: number | null;
  status: SupportCaseStatus;
  priority: SupportCasePriority;
  category: string;
  title: string;
  detail: string | null;
  customer_id: string | null;
  customer_email: string | null;
  customer_name: string | null;
  order_id: string | null;
  order_number: number | null;
  source_type: string | null;
  source_id: string | null;
  assigned_to: string | null;
  last_message_at: string | null;
  resolved_at: string | null;
  closed_at: string | null;
  note_count: number;
  created_at: string;
  updated_at: string;
  sort_priority: number;
}

export interface CustomerServiceCaseSummary {
  total_open: number;
  persisted_open: number;
  candidate_count: number;
  urgent_count: number;
  high_count: number;
  payment_count: number;
  return_count: number;
  oldest_created_at: string | null;
}

export interface CustomerServiceCaseFilters {
  category?: string;
  status?: string;
  priority?: string;
  q?: string;
  limit?: number;
}

export interface SupportCaseDetail {
  id: string;
  case_number: number;
  status: SupportCaseStatus;
  priority: SupportCasePriority;
  category: string;
  title: string;
  description: string | null;
  customer_id: string | null;
  customer_email: string | null;
  customer_name: string | null;
  order_id: string | null;
  order_number: number | null;
  source_type: string | null;
  source_id: string | null;
  assigned_to: string | null;
  resolution_code_id: string | null;
  resolution_code_key: string | null;
  resolution_title: string | null;
  root_cause: string | null;
  resolution_summary: string | null;
  resolution_recorded_at: string | null;
  last_message_at: string | null;
  resolved_at: string | null;
  closed_at: string | null;
  metadata: unknown;
  erstellt_am: string;
  aktualisiert_am: string;
}

export interface SupportCaseNote {
  id: string;
  case_id: string;
  note_type: "internal" | "customer" | "system";
  body: string;
  metadata: unknown;
  erstellt_von: string | null;
  erstellt_am: string;
}

export interface SupportCaseReplyTemplate {
  id: string;
  template_key: string;
  category: string;
  title: string;
  subject: string | null;
  body: string;
  tags: string[];
  erstellt_am: string;
  aktualisiert_am: string;
}

export type SupportCaseMessageChannel = "email" | "telegram" | "whatsapp" | "phone" | "internal";
export type SupportCaseMessageStatus = "draft" | "queued" | "sent" | "failed" | "cancelled";

export interface SupportCaseMessage {
  id: string;
  case_id: string;
  channel: SupportCaseMessageChannel;
  direction: "outbound" | "inbound";
  status: SupportCaseMessageStatus;
  subject: string | null;
  body: string;
  recipient_customer_id: string | null;
  recipient_email: string | null;
  recipient_telegram_chat_id: string | null;
  provider: string | null;
  provider_message_id: string | null;
  provider_response: unknown;
  error_message: string | null;
  sent_at: string | null;
  sent_by: string | null;
  created_by: string | null;
  metadata: unknown;
  erstellt_am: string;
  aktualisiert_am: string;
}

export interface SupportCaseSlaSummary {
  open_count: number;
  overdue_count: number;
  due_soon_count: number;
  waiting_customer_count: number;
  unassigned_count: number;
  draft_count: number;
  failed_message_count: number;
  avg_age_hours: number | null;
}

export interface SupportCaseSlaRow {
  case_id: string;
  case_number: number;
  status: SupportCaseStatus;
  priority: SupportCasePriority;
  category: string;
  title: string;
  customer_email: string | null;
  customer_name: string | null;
  order_id: string | null;
  order_number: number | null;
  source_type: string | null;
  source_id: string | null;
  assigned_to: string | null;
  assigned_name: string | null;
  assigned_email: string | null;
  sla_due_at: string | null;
  first_response_due_at: string | null;
  last_agent_response_at: string | null;
  escalated_at: string | null;
  escalation_reason: string | null;
  created_at: string;
  updated_at: string;
  age_hours: string | number;
  sla_state: "overdue" | "due_soon" | "on_track" | "waiting_customer" | "closed";
  minutes_until_due: number | null;
  note_count: number;
  message_count: number;
  draft_count: number;
  failed_message_count: number;
}

export interface SupportCaseWorkloadRow {
  assigned_to: string | null;
  assigned_name: string | null;
  assigned_email: string | null;
  open_count: number;
  overdue_count: number;
  due_soon_count: number;
  urgent_count: number;
  high_count: number;
  draft_count: number;
  failed_message_count: number;
}

export interface SupportCaseSlaFilters {
  state?: string;
  assignedTo?: string;
  priority?: string;
  category?: string;
  limit?: number;
}

export interface SupportCaseSuggestionSummary {
  total_open: number;
  critical_count: number;
  warn_count: number;
  priority_count: number;
  owner_count: number;
  template_count: number;
  next_step_count: number;
}

export interface SupportCaseSuggestionRow {
  suggestion_id: string;
  case_id: string;
  case_number: number;
  case_title: string;
  status: SupportCaseStatus;
  priority: SupportCasePriority;
  category: string;
  sla_state: string;
  assigned_to: string | null;
  assigned_name: string | null;
  assigned_email: string | null;
  customer_email: string | null;
  customer_name: string | null;
  order_id: string | null;
  order_number: number | null;
  rule_key: string;
  title: string;
  action_type: "set_priority" | "assign_owner" | "set_status" | "use_template" | "next_step";
  severity: "info" | "warn" | "critical";
  confidence: string | number;
  reason: string | null;
  suggested_priority: SupportCasePriority | null;
  suggested_assigned_to: string | null;
  suggested_assigned_name: string | null;
  suggested_assigned_email: string | null;
  suggested_status: SupportCaseStatus | null;
  suggested_template_key: string | null;
  suggested_next_step: string | null;
  updated_at: string;
  sla_due_at: string | null;
  minutes_until_due: number | null;
}

export interface SupportCaseSuggestionFilters {
  severity?: string;
  actionType?: string;
  category?: string;
  limit?: number;
}

export interface SupportCaseResolutionCode {
  id: string;
  code_key: string;
  category: string;
  title: string;
  description: string | null;
  default_root_cause: string | null;
  default_summary: string | null;
  severity: "info" | "warn" | "critical";
  tags: string[];
  erstellt_am: string;
  aktualisiert_am: string;
}

export interface SupportCaseKnowledgeArticle {
  id: string;
  article_key: string;
  category: string;
  title: string;
  summary: string | null;
  body: string;
  resolution_code_id: string | null;
  resolution_code_key: string | null;
  resolution_title: string | null;
  tags: string[];
  erstellt_am: string;
  aktualisiert_am: string;
}

export interface SupportCaseResolutionStat {
  resolution_code_id: string;
  code_key: string;
  category: string;
  title: string;
  severity: "info" | "warn" | "critical";
  tags: string[];
  total_cases: number;
  resolved_cases: number;
  still_open_cases: number;
  last_used_at: string | null;
  article_count: number;
}

export interface SupportCaseInsightsSummary {
  total_cases: number;
  open_cases: number;
  resolved_cases: number;
  waiting_customer_cases: number;
  urgent_cases: number;
  overdue_cases: number;
  due_soon_cases: number;
  unassigned_open_cases: number;
  resolved_without_code: number;
  cases_with_resolution_code: number;
  open_suggestions: number;
  draft_messages: number;
  failed_messages: number;
  avg_resolution_hours: number | null;
  avg_open_age_hours: number | null;
}

export interface SupportCaseCategoryInsight {
  category: string;
  total_cases: number;
  open_cases: number;
  overdue_cases: number;
  due_soon_cases: number;
  urgent_cases: number;
  resolved_without_code: number;
  avg_open_age_hours: number | null;
  last_activity_at: string | null;
}

export interface SupportCaseWeeklyInsight {
  week_start: string;
  created_cases: number;
  resolved_cases: number;
  high_priority_cases: number;
  payment_cases: number;
  aftersales_cases: number;
  avg_resolution_hours: number | null;
}

export interface SupportCaseAgentInsight {
  assigned_to: string | null;
  assigned_name: string;
  assigned_email: string | null;
  open_cases: number;
  overdue_cases: number;
  due_soon_cases: number;
  urgent_cases: number;
  resolved_cases: number;
  avg_open_age_hours: number | null;
}

export interface SupportCaseResolutionInsight {
  code_key: string;
  title: string;
  category: string;
  root_cause: string;
  total_cases: number;
  still_open_cases: number;
  resolved_cases: number;
  last_resolution_at: string | null;
  avg_resolution_hours: number | null;
}

function clean(value: string | undefined): string | undefined {
  const v = value?.trim();
  return v ? v : undefined;
}

export async function customerServiceCaseSummary(): Promise<CustomerServiceCaseSummary> {
  const r = await query<CustomerServiceCaseSummary>(`
    SELECT
      COUNT(*) FILTER (WHERE status NOT IN ('resolved','closed','cancelled'))::int AS total_open,
      COUNT(*) FILTER (WHERE persisted = true AND status NOT IN ('resolved','closed','cancelled'))::int AS persisted_open,
      COUNT(*) FILTER (WHERE persisted = false)::int AS candidate_count,
      COUNT(*) FILTER (WHERE priority = 'urgent')::int AS urgent_count,
      COUNT(*) FILTER (WHERE priority = 'high')::int AS high_count,
      COUNT(*) FILTER (WHERE category = 'payment')::int AS payment_count,
      COUNT(*) FILTER (WHERE category = 'return')::int AS return_count,
      MIN(created_at)::text AS oldest_created_at
    FROM sebo.customer_service_case_inbox
  `);
  return r.rows[0] ?? {
    total_open: 0,
    persisted_open: 0,
    candidate_count: 0,
    urgent_count: 0,
    high_count: 0,
    payment_count: 0,
    return_count: 0,
    oldest_created_at: null,
  };
}

export async function customerServiceCasesListe(filters: CustomerServiceCaseFilters = {}): Promise<CustomerServiceCaseRow[]> {
  const where: string[] = [];
  const values: unknown[] = [];
  let idx = 1;
  const category = clean(filters.category);
  const status = clean(filters.status);
  const priority = clean(filters.priority);
  const q = clean(filters.q);

  if (category && category !== "all") {
    where.push(`csi.category = $${idx++}`);
    values.push(category);
  }
  if (status && status !== "all") {
    where.push(`csi.status = $${idx++}`);
    values.push(status);
  }
  if (priority && priority !== "all") {
    where.push(`csi.priority = $${idx++}`);
    values.push(priority);
  }
  if (q) {
    where.push(`(
      csi.title ILIKE $${idx}
      OR csi.detail ILIKE $${idx}
      OR csi.customer_email ILIKE $${idx}
      OR csi.customer_name ILIKE $${idx}
      OR csi.source_id ILIKE $${idx}
      OR csi.order_number::text ILIKE $${idx}
      OR csi.case_number::text ILIKE $${idx}
    )`);
    values.push(`%${q}%`);
    idx++;
  }

  const limit = Math.min(Math.max(filters.limit ?? 120, 20), 300);
  values.push(limit);
  const sqlWhere = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const r = await query<CustomerServiceCaseRow>(
    `SELECT inbox_id, case_id, persisted, case_number, status, priority, category,
            title, detail, customer_id, customer_email, customer_name, order_id,
            order_number, source_type, source_id, assigned_to,
            last_message_at::text, resolved_at::text, closed_at::text,
            note_count, created_at::text, updated_at::text, sort_priority
     FROM sebo.customer_service_case_inbox csi
     ${sqlWhere}
     ORDER BY sort_priority DESC, updated_at DESC, created_at ASC
     LIMIT $${idx}`,
    values,
  );
  return r.rows;
}

export async function supportCaseCreateFromSource(input: {
  sourceType: string;
  sourceId: string;
  actorId?: string | null;
}): Promise<string> {
  return withTransaction(async (client) => {
    const source = await client.query<CustomerServiceCaseRow>(
      `SELECT * FROM sebo.customer_service_case_inbox
       WHERE source_type = $1 AND source_id = $2
       ORDER BY persisted DESC
       LIMIT 1`,
      [input.sourceType, input.sourceId],
    );
    const row = source.rows[0];
    if (!row) throw new Error("Case-Quelle nicht gefunden");
    if (row.case_id) return row.case_id;

    const res = await client.query<{ id: string }>(
      `INSERT INTO sebo.support_cases
         (status, priority, category, title, description, customer_id, customer_email,
          customer_name, order_id, source_type, source_id, metadata, erstellt_von)
       VALUES ('open',$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12)
       ON CONFLICT (source_type, source_id) DO UPDATE SET aktualisiert_am = now()
       RETURNING id`,
      [
        row.priority,
        row.category,
        row.title,
        row.detail,
        row.customer_id,
        row.customer_email,
        row.customer_name,
        row.order_id,
        input.sourceType,
        input.sourceId,
        JSON.stringify({ source: "customer_service_case_inbox", inbox_id: row.inbox_id }),
        input.actorId ?? null,
      ],
    );
    return res.rows[0].id;
  });
}

export async function supportCaseUpdate(input: {
  caseId: string;
  status?: SupportCaseStatus;
  priority?: SupportCasePriority;
  assignedTo?: string | null;
}): Promise<{ orderId: string | null }> {
  const fields = ["aktualisiert_am = now()"];
  const values: unknown[] = [input.caseId];
  let idx = 2;
  if (input.status) {
    fields.push(`status = $${idx++}`);
    values.push(input.status);
    if (input.status === "resolved") fields.push("resolved_at = COALESCE(resolved_at, now())");
    if (input.status === "closed") fields.push("closed_at = COALESCE(closed_at, now())");
  }
  if (input.priority) {
    fields.push(`priority = $${idx++}`);
    values.push(input.priority);
  }
  if (input.assignedTo !== undefined) {
    fields.push(`assigned_to = $${idx++}`);
    values.push(input.assignedTo);
  }
  const r = await query<{ order_id: string | null }>(
    `UPDATE sebo.support_cases SET ${fields.join(", ")} WHERE id = $1 RETURNING order_id`,
    values,
  );
  const row = r.rows[0];
  if (!row) throw new Error("Support Case nicht gefunden");
  return { orderId: row.order_id };
}

export async function supportCaseNoteAdd(input: {
  caseId: string;
  body: string;
  noteType?: "internal" | "customer" | "system";
  actorId?: string | null;
}): Promise<{ orderId: string | null }> {
  return withTransaction(async (client) => {
    const caseRow = await client.query<{ order_id: string | null }>(
      `SELECT order_id FROM sebo.support_cases WHERE id = $1`,
      [input.caseId],
    );
    const found = caseRow.rows[0];
    if (!found) throw new Error("Support Case nicht gefunden");
    await client.query(
      `INSERT INTO sebo.support_case_notes (case_id, note_type, body, metadata, erstellt_von)
       VALUES ($1,$2,$3,$4::jsonb,$5)`,
      [input.caseId, input.noteType ?? "internal", input.body.trim(), JSON.stringify({ source: "admin" }), input.actorId ?? null],
    );
    await client.query(
      `UPDATE sebo.support_cases SET last_message_at = now(), aktualisiert_am = now() WHERE id = $1`,
      [input.caseId],
    );
    return { orderId: found.order_id };
  });
}

export async function supportCaseById(caseId: string): Promise<SupportCaseDetail | null> {
  const r = await query<SupportCaseDetail>(
    `SELECT sc.id, sc.case_number, sc.status, sc.priority, sc.category, sc.title,
            sc.description, sc.customer_id, sc.customer_email, sc.customer_name,
            sc.order_id, o.order_number, sc.source_type, sc.source_id,
            sc.assigned_to, sc.resolution_code_id, rc.code_key AS resolution_code_key,
            rc.title AS resolution_title, sc.root_cause, sc.resolution_summary,
            sc.resolution_recorded_at::text,
            sc.last_message_at::text, sc.resolved_at::text,
            sc.closed_at::text, sc.metadata, sc.erstellt_am::text, sc.aktualisiert_am::text
     FROM sebo.support_cases sc
     LEFT JOIN sebo.orders o ON o.id = sc.order_id
     LEFT JOIN sebo.support_case_resolution_codes rc ON rc.id = sc.resolution_code_id
     WHERE sc.id = $1`,
    [caseId],
  );
  return r.rows[0] ?? null;
}

export async function supportCaseNotesListe(caseId: string): Promise<SupportCaseNote[]> {
  const r = await query<SupportCaseNote>(
    `SELECT id, case_id, note_type, body, metadata, erstellt_von, erstellt_am::text
     FROM sebo.support_case_notes
     WHERE case_id = $1
     ORDER BY erstellt_am DESC`,
    [caseId],
  );
  return r.rows;
}

export async function supportCaseReplyTemplatesListe(category?: string | null): Promise<SupportCaseReplyTemplate[]> {
  const values: unknown[] = [];
  let where = "WHERE aktiv = true";
  if (category && category !== "general") {
    values.push(category);
    where += " AND category IN ('general', $1)";
  }
  const r = await query<SupportCaseReplyTemplate>(
    `SELECT id, template_key, category, title, subject, body, tags, erstellt_am::text, aktualisiert_am::text
     FROM sebo.support_case_reply_templates
     ${where}
     ORDER BY CASE WHEN category = 'general' THEN 1 ELSE 0 END, title ASC`,
    values,
  );
  return r.rows;
}

export async function supportCaseMessagesListe(caseId: string): Promise<SupportCaseMessage[]> {
  const r = await query<SupportCaseMessage>(
    `SELECT id, case_id, channel, direction, status, subject, body,
            recipient_customer_id, recipient_email, recipient_telegram_chat_id::text,
            provider, provider_message_id, provider_response, error_message,
            sent_at::text, sent_by, created_by, metadata, erstellt_am::text, aktualisiert_am::text
     FROM sebo.support_case_messages
     WHERE case_id = $1
     ORDER BY erstellt_am DESC`,
    [caseId],
  );
  return r.rows;
}

export async function supportCaseMessageCreate(input: {
  caseId: string;
  channel: SupportCaseMessageChannel;
  subject?: string | null;
  body: string;
  actorId?: string | null;
}): Promise<{ id: string; orderId: string | null }> {
  return withTransaction(async (client) => {
    const ctx = await client.query<{
      order_id: string | null;
      customer_id: string | null;
      customer_email: string | null;
      telegram_chat_id: string | null;
    }>(
      `SELECT sc.order_id, sc.customer_id, sc.customer_email,
              c.telegram_chat_id::text
       FROM sebo.support_cases sc
       LEFT JOIN sebo.customers c ON c.id = sc.customer_id
       WHERE sc.id = $1`,
      [input.caseId],
    );
    const row = ctx.rows[0];
    if (!row) throw new Error("Support Case nicht gefunden");
    const recipientEmail = input.channel === "email" && !istPlatzhalterEmail(row.customer_email) ? row.customer_email : null;
    const recipientTelegram = input.channel === "telegram" ? row.telegram_chat_id : null;
    const r = await client.query<{ id: string }>(
      `INSERT INTO sebo.support_case_messages
         (case_id, channel, direction, status, subject, body, recipient_customer_id,
          recipient_email, recipient_telegram_chat_id, created_by, metadata)
       VALUES ($1,$2,'outbound','draft',$3,$4,$5,$6,$7,$8,$9::jsonb)
       RETURNING id`,
      [
        input.caseId,
        input.channel,
        input.subject?.trim() || null,
        input.body.trim(),
        row.customer_id,
        recipientEmail,
        recipientTelegram,
        input.actorId ?? null,
        JSON.stringify({ created_from: "case_detail" }),
      ],
    );
    await client.query(`UPDATE sebo.support_cases SET last_message_at = now(), aktualisiert_am = now() WHERE id = $1`, [input.caseId]);
    return { id: r.rows[0].id, orderId: row.order_id };
  });
}

export async function supportCaseAssign(input: {
  caseId: string;
  assignedTo?: string | null;
  actorId?: string | null;
}): Promise<{ orderId: string | null }> {
  const assignedTo = input.assignedTo?.trim() || null;
  const r = await query<{ order_id: string | null }>(
    `UPDATE sebo.support_cases
     SET assigned_to = $2, aktualisiert_am = now()
     WHERE id = $1
     RETURNING order_id`,
    [input.caseId, assignedTo],
  );
  const row = r.rows[0];
  if (!row) throw new Error("Support Case nicht gefunden");
  return { orderId: row.order_id };
}

export async function supportCaseSlaSummary(): Promise<SupportCaseSlaSummary> {
  const r = await query<SupportCaseSlaSummary>(`
    SELECT
      COUNT(*) FILTER (WHERE status NOT IN ('resolved','closed','cancelled'))::int AS open_count,
      COUNT(*) FILTER (WHERE sla_state = 'overdue')::int AS overdue_count,
      COUNT(*) FILTER (WHERE sla_state = 'due_soon')::int AS due_soon_count,
      COUNT(*) FILTER (WHERE sla_state = 'waiting_customer')::int AS waiting_customer_count,
      COUNT(*) FILTER (WHERE assigned_to IS NULL AND status NOT IN ('resolved','closed','cancelled'))::int AS unassigned_count,
      COALESCE(SUM(draft_count), 0)::int AS draft_count,
      COALESCE(SUM(failed_message_count), 0)::int AS failed_message_count,
      ROUND(AVG(age_hours) FILTER (WHERE status NOT IN ('resolved','closed','cancelled'))::numeric, 1)::float AS avg_age_hours
    FROM sebo.support_case_sla_dashboard
  `);
  return r.rows[0] ?? {
    open_count: 0,
    overdue_count: 0,
    due_soon_count: 0,
    waiting_customer_count: 0,
    unassigned_count: 0,
    draft_count: 0,
    failed_message_count: 0,
    avg_age_hours: null,
  };
}

export async function supportCaseSlaRows(filters: SupportCaseSlaFilters = {}): Promise<SupportCaseSlaRow[]> {
  const where: string[] = [];
  const values: unknown[] = [];
  let idx = 1;
  const state = clean(filters.state);
  const priority = clean(filters.priority);
  const category = clean(filters.category);
  const assignedTo = clean(filters.assignedTo);
  if (state && state !== "all") {
    where.push(`sla_state = $${idx++}`);
    values.push(state);
  }
  if (priority && priority !== "all") {
    where.push(`priority = $${idx++}`);
    values.push(priority);
  }
  if (category && category !== "all") {
    where.push(`category = $${idx++}`);
    values.push(category);
  }
  if (assignedTo && assignedTo !== "all") {
    if (assignedTo === "unassigned") {
      where.push("assigned_to IS NULL");
    } else {
      where.push(`assigned_to = $${idx++}`);
      values.push(assignedTo);
    }
  }
  const limit = Math.min(Math.max(filters.limit ?? 120, 20), 300);
  values.push(limit);
  const sqlWhere = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const r = await query<SupportCaseSlaRow>(
    `SELECT case_id, case_number, status, priority, category, title,
            customer_email, customer_name, order_id, order_number, source_type, source_id,
            assigned_to, assigned_name, assigned_email, sla_due_at::text,
            first_response_due_at::text, last_agent_response_at::text,
            escalated_at::text, escalation_reason, created_at::text, updated_at::text,
            age_hours, sla_state, minutes_until_due, note_count, message_count,
            draft_count, failed_message_count
     FROM sebo.support_case_sla_dashboard
     ${sqlWhere}
     ORDER BY
       CASE sla_state WHEN 'overdue' THEN 5 WHEN 'due_soon' THEN 4 WHEN 'on_track' THEN 3 WHEN 'waiting_customer' THEN 2 ELSE 1 END DESC,
       CASE priority WHEN 'urgent' THEN 4 WHEN 'high' THEN 3 WHEN 'normal' THEN 2 ELSE 1 END DESC,
       sla_due_at ASC NULLS LAST,
       updated_at DESC
     LIMIT $${idx}`,
    values,
  );
  return r.rows;
}

export async function supportCaseWorkloadRows(): Promise<SupportCaseWorkloadRow[]> {
  const r = await query<SupportCaseWorkloadRow>(`
    SELECT assigned_to, COALESCE(assigned_name, 'Unassigned') AS assigned_name, assigned_email,
           COUNT(*) FILTER (WHERE status NOT IN ('resolved','closed','cancelled'))::int AS open_count,
           COUNT(*) FILTER (WHERE sla_state = 'overdue')::int AS overdue_count,
           COUNT(*) FILTER (WHERE sla_state = 'due_soon')::int AS due_soon_count,
           COUNT(*) FILTER (WHERE priority = 'urgent' AND status NOT IN ('resolved','closed','cancelled'))::int AS urgent_count,
           COUNT(*) FILTER (WHERE priority = 'high' AND status NOT IN ('resolved','closed','cancelled'))::int AS high_count,
           COALESCE(SUM(draft_count), 0)::int AS draft_count,
           COALESCE(SUM(failed_message_count), 0)::int AS failed_message_count
    FROM sebo.support_case_sla_dashboard
    WHERE status NOT IN ('resolved','closed','cancelled')
    GROUP BY assigned_to, assigned_name, assigned_email
    ORDER BY overdue_count DESC, due_soon_count DESC, open_count DESC, assigned_name ASC
  `);
  return r.rows;
}

export async function supportCaseSuggestionSummary(): Promise<SupportCaseSuggestionSummary> {
  const r = await query<SupportCaseSuggestionSummary>(`
    SELECT
      COUNT(*)::int AS total_open,
      COUNT(*) FILTER (WHERE severity = 'critical')::int AS critical_count,
      COUNT(*) FILTER (WHERE severity = 'warn')::int AS warn_count,
      COUNT(*) FILTER (WHERE action_type = 'set_priority')::int AS priority_count,
      COUNT(*) FILTER (WHERE action_type = 'assign_owner')::int AS owner_count,
      COUNT(*) FILTER (WHERE action_type = 'use_template')::int AS template_count,
      COUNT(*) FILTER (WHERE action_type = 'next_step')::int AS next_step_count
    FROM sebo.support_case_safe_suggestions
  `);
  return r.rows[0] ?? { total_open: 0, critical_count: 0, warn_count: 0, priority_count: 0, owner_count: 0, template_count: 0, next_step_count: 0 };
}

export async function supportCaseSuggestionsListe(filters: SupportCaseSuggestionFilters = {}): Promise<SupportCaseSuggestionRow[]> {
  const where: string[] = [];
  const values: unknown[] = [];
  let idx = 1;
  const severity = clean(filters.severity);
  const actionType = clean(filters.actionType);
  const category = clean(filters.category);
  if (severity && severity !== "all") {
    where.push(`severity = $${idx++}`);
    values.push(severity);
  }
  if (actionType && actionType !== "all") {
    where.push(`action_type = $${idx++}`);
    values.push(actionType);
  }
  if (category && category !== "all") {
    where.push(`category = $${idx++}`);
    values.push(category);
  }
  const limit = Math.min(Math.max(filters.limit ?? 120, 20), 300);
  values.push(limit);
  const sqlWhere = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const r = await query<SupportCaseSuggestionRow>(
    `SELECT suggestion_id, case_id, case_number, case_title, status, priority,
            category, sla_state, assigned_to, assigned_name, assigned_email,
            customer_email, customer_name, order_id, order_number, rule_key,
            title, action_type, severity, confidence, reason, suggested_priority,
            suggested_assigned_to, suggested_assigned_name, suggested_assigned_email,
            suggested_status, suggested_template_key, suggested_next_step,
            updated_at::text, sla_due_at::text, minutes_until_due
     FROM sebo.support_case_safe_suggestions
     ${sqlWhere}
     ORDER BY
       CASE severity WHEN 'critical' THEN 3 WHEN 'warn' THEN 2 ELSE 1 END DESC,
       confidence DESC,
       minutes_until_due ASC NULLS LAST,
       updated_at DESC
     LIMIT $${idx}`,
    values,
  );
  return r.rows;
}

export async function supportCaseSuggestionDismiss(input: {
  caseId: string;
  ruleKey: string;
  actorId?: string | null;
  note?: string | null;
}): Promise<{ orderId: string | null }> {
  return withTransaction(async (client) => {
    const found = await client.query<{ order_id: string | null }>(`SELECT order_id FROM sebo.support_cases WHERE id = $1`, [input.caseId]);
    const row = found.rows[0];
    if (!row) throw new Error("Support Case nicht gefunden");
    await client.query(
      `INSERT INTO sebo.support_case_suggestion_decisions (case_id, rule_key, decision, decided_by, note, metadata)
       VALUES ($1,$2,'dismissed',$3,$4,$5::jsonb)
       ON CONFLICT (case_id, rule_key) DO UPDATE SET decision = 'dismissed', decided_by = EXCLUDED.decided_by, decided_at = now(), note = EXCLUDED.note, metadata = EXCLUDED.metadata`,
      [input.caseId, input.ruleKey, input.actorId ?? null, input.note ?? null, JSON.stringify({ source: "admin" })],
    );
    return { orderId: row.order_id };
  });
}

export async function supportCaseSuggestionApply(input: {
  caseId: string;
  ruleKey: string;
  actorId?: string | null;
}): Promise<{ orderId: string | null; actionType: string }> {
  return withTransaction(async (client) => {
    const s = await client.query<SupportCaseSuggestionRow>(
      `SELECT * FROM sebo.support_case_safe_suggestions WHERE case_id = $1 AND rule_key = $2 LIMIT 1`,
      [input.caseId, input.ruleKey],
    );
    const suggestion = s.rows[0];
    if (!suggestion) throw new Error("Vorschlag nicht gefunden oder bereits entschieden");

    if (suggestion.action_type === "set_priority" && suggestion.suggested_priority) {
      await client.query(`UPDATE sebo.support_cases SET priority = $2, aktualisiert_am = now() WHERE id = $1`, [input.caseId, suggestion.suggested_priority]);
    } else if (suggestion.action_type === "assign_owner") {
      await client.query(`UPDATE sebo.support_cases SET assigned_to = $2, aktualisiert_am = now() WHERE id = $1`, [input.caseId, suggestion.suggested_assigned_to]);
    } else if (suggestion.action_type === "set_status" && suggestion.suggested_status) {
      await client.query(`UPDATE sebo.support_cases SET status = $2, aktualisiert_am = now() WHERE id = $1`, [input.caseId, suggestion.suggested_status]);
    }

    await client.query(
      `INSERT INTO sebo.support_case_suggestion_decisions (case_id, rule_key, decision, decided_by, metadata)
       VALUES ($1,$2,'applied',$3,$4::jsonb)
       ON CONFLICT (case_id, rule_key) DO UPDATE SET decision = 'applied', decided_by = EXCLUDED.decided_by, decided_at = now(), metadata = EXCLUDED.metadata`,
      [input.caseId, input.ruleKey, input.actorId ?? null, JSON.stringify({ action_type: suggestion.action_type, safe_manual_apply: true })],
    );
    return { orderId: suggestion.order_id, actionType: suggestion.action_type };
  });
}

export async function supportCaseResolutionCodesListe(category?: string | null): Promise<SupportCaseResolutionCode[]> {
  const values: unknown[] = [];
  let where = "WHERE aktiv = true";
  if (category && category !== "all") {
    values.push(category);
    where += " AND category IN ('general', $1)";
  }
  const r = await query<SupportCaseResolutionCode>(
    `SELECT id, code_key, category, title, description, default_root_cause,
            default_summary, severity, tags, erstellt_am::text, aktualisiert_am::text
     FROM sebo.support_case_resolution_codes
     ${where}
     ORDER BY CASE WHEN category = 'general' THEN 1 ELSE 0 END, severity DESC, title ASC`,
    values,
  );
  return r.rows;
}

export async function supportCaseKnowledgeArticlesListe(category?: string | null): Promise<SupportCaseKnowledgeArticle[]> {
  const values: unknown[] = [];
  let where = "WHERE ka.aktiv = true";
  if (category && category !== "all") {
    values.push(category);
    where += " AND ka.category IN ('general', $1)";
  }
  const r = await query<SupportCaseKnowledgeArticle>(
    `SELECT ka.id, ka.article_key, ka.category, ka.title, ka.summary, ka.body,
            ka.resolution_code_id, rc.code_key AS resolution_code_key,
            rc.title AS resolution_title, ka.tags, ka.erstellt_am::text, ka.aktualisiert_am::text
     FROM sebo.support_case_knowledge_articles ka
     LEFT JOIN sebo.support_case_resolution_codes rc ON rc.id = ka.resolution_code_id
     ${where}
     ORDER BY CASE WHEN ka.category = 'general' THEN 1 ELSE 0 END, ka.title ASC`,
    values,
  );
  return r.rows;
}

export async function supportCaseResolutionStats(): Promise<SupportCaseResolutionStat[]> {
  const r = await query<SupportCaseResolutionStat>(
    `SELECT resolution_code_id, code_key, category, title, severity, tags,
            total_cases, resolved_cases, still_open_cases, last_used_at, article_count
     FROM sebo.support_case_resolution_library_stats
     ORDER BY total_cases DESC, article_count DESC, title ASC`,
  );
  return r.rows;
}

export async function supportCaseInsightsSummary(): Promise<SupportCaseInsightsSummary> {
  const r = await query<SupportCaseInsightsSummary>(`SELECT * FROM sebo.support_case_insights_summary LIMIT 1`);
  return r.rows[0] ?? {
    total_cases: 0,
    open_cases: 0,
    resolved_cases: 0,
    waiting_customer_cases: 0,
    urgent_cases: 0,
    overdue_cases: 0,
    due_soon_cases: 0,
    unassigned_open_cases: 0,
    resolved_without_code: 0,
    cases_with_resolution_code: 0,
    open_suggestions: 0,
    draft_messages: 0,
    failed_messages: 0,
    avg_resolution_hours: null,
    avg_open_age_hours: null,
  };
}

export async function supportCaseCategoryInsights(): Promise<SupportCaseCategoryInsight[]> {
  const r = await query<SupportCaseCategoryInsight>(
    `SELECT category, total_cases, open_cases, overdue_cases, due_soon_cases,
            urgent_cases, resolved_without_code, avg_open_age_hours, last_activity_at
     FROM sebo.support_case_category_insights
     ORDER BY overdue_cases DESC, open_cases DESC, total_cases DESC, category ASC`,
  );
  return r.rows;
}

export async function supportCaseWeeklyInsights(): Promise<SupportCaseWeeklyInsight[]> {
  const r = await query<SupportCaseWeeklyInsight>(
    `SELECT week_start::text, created_cases, resolved_cases, high_priority_cases,
            payment_cases, aftersales_cases, avg_resolution_hours
     FROM sebo.support_case_weekly_insights
     ORDER BY week_start DESC
     LIMIT 12`,
  );
  return r.rows;
}

export async function supportCaseAgentInsights(): Promise<SupportCaseAgentInsight[]> {
  const r = await query<SupportCaseAgentInsight>(
    `SELECT assigned_to, assigned_name, assigned_email, open_cases, overdue_cases,
            due_soon_cases, urgent_cases, resolved_cases, avg_open_age_hours
     FROM sebo.support_case_agent_insights
     ORDER BY overdue_cases DESC, due_soon_cases DESC, open_cases DESC, assigned_name ASC`,
  );
  return r.rows;
}

export async function supportCaseResolutionInsights(): Promise<SupportCaseResolutionInsight[]> {
  const r = await query<SupportCaseResolutionInsight>(
    `SELECT code_key, title, category, root_cause, total_cases, still_open_cases,
            resolved_cases, last_resolution_at, avg_resolution_hours
     FROM sebo.support_case_resolution_insights
     ORDER BY total_cases DESC, still_open_cases DESC, title ASC
     LIMIT 20`,
  );
  return r.rows;
}

export async function supportCaseRecordResolution(input: {
  caseId: string;
  resolutionCodeId?: string | null;
  rootCause?: string | null;
  resolutionSummary?: string | null;
  markResolved?: boolean;
  actorId?: string | null;
}): Promise<{ orderId: string | null }> {
  return withTransaction(async (client) => {
    const found = await client.query<{ order_id: string | null }>(`SELECT order_id FROM sebo.support_cases WHERE id = $1`, [input.caseId]);
    const row = found.rows[0];
    if (!row) throw new Error("Support Case nicht gefunden");
    await client.query(
      `UPDATE sebo.support_cases
       SET resolution_code_id = $2,
           root_cause = $3,
           resolution_summary = $4,
           resolution_recorded_at = now(),
           resolution_recorded_by = $5,
           status = CASE WHEN $6::boolean THEN 'resolved' ELSE status END,
           resolved_at = CASE WHEN $6::boolean THEN COALESCE(resolved_at, now()) ELSE resolved_at END,
           aktualisiert_am = now()
       WHERE id = $1`,
      [
        input.caseId,
        input.resolutionCodeId ?? null,
        input.rootCause?.trim() || null,
        input.resolutionSummary?.trim() || null,
        input.actorId ?? null,
        input.markResolved === true,
      ],
    );
    await client.query(
      `INSERT INTO sebo.support_case_notes (case_id, note_type, body, metadata, erstellt_von)
       VALUES ($1,'system',$2,$3::jsonb,$4)`,
      [
        input.caseId,
        input.markResolved ? "Resolution dokumentiert und Case auf resolved gesetzt." : "Resolution dokumentiert.",
        JSON.stringify({ source: "resolution_library", resolution_code_id: input.resolutionCodeId ?? null }),
        input.actorId ?? null,
      ],
    );
    return { orderId: row.order_id };
  });
}

export async function supportCaseMessageDispatch(input: {
  messageId: string;
  actorId?: string | null;
}): Promise<{ caseId: string; orderId: string | null; status: SupportCaseMessageStatus; message: string }> {
  return withTransaction(async (client) => {
    const msg = await client.query<SupportCaseMessage & { order_id: string | null; bot_access_token: string | null }>(
      `SELECT m.id, m.case_id, m.channel, m.direction, m.status, m.subject, m.body,
              m.recipient_customer_id, m.recipient_email, m.recipient_telegram_chat_id::text,
              m.provider, m.provider_message_id, m.provider_response, m.error_message,
              m.sent_at::text, m.sent_by, m.created_by, m.metadata, m.erstellt_am::text, m.aktualisiert_am::text,
              sc.order_id, k.access_token AS bot_access_token
       FROM sebo.support_case_messages m
       JOIN sebo.support_cases sc ON sc.id = m.case_id
       LEFT JOIN LATERAL (
         SELECT access_token FROM sebo.kanal_konten
         WHERE kanal = 'telegram' AND aktiv = true
         ORDER BY id DESC LIMIT 1
       ) k ON true
       WHERE m.id = $1
       FOR UPDATE OF m`,
      [input.messageId],
    );
    const row = msg.rows[0];
    if (!row) throw new Error("Case Message nicht gefunden");
    if (row.status !== "draft") throw new Error("Nur Draft-Nachrichten können freigegeben werden");

    if (row.channel === "telegram") {
      if (!row.recipient_telegram_chat_id) {
        await client.query(
          `UPDATE sebo.support_case_messages SET status = 'failed', error_message = $2, aktualisiert_am = now() WHERE id = $1`,
          [row.id, "Customer hat keinen aktiven Telegram Chat"],
        );
        return { caseId: row.case_id, orderId: row.order_id, status: "failed", message: "Telegram Chat fehlt." };
      }
      if (!row.bot_access_token) {
        await client.query(
          `UPDATE sebo.support_case_messages SET status = 'failed', error_message = $2, aktualisiert_am = now() WHERE id = $1`,
          [row.id, "Telegram Bot ist nicht aktiv konfiguriert"],
        );
        return { caseId: row.case_id, orderId: row.order_id, status: "failed", message: "Telegram Bot fehlt." };
      }
      try {
        const sent = await sendMessage(row.bot_access_token, row.recipient_telegram_chat_id, row.body, { disable_web_page_preview: true });
        await client.query(
          `UPDATE sebo.support_case_messages
           SET status = 'sent', provider = 'telegram', provider_message_id = $2,
               provider_response = $3::jsonb, sent_at = now(), sent_by = $4, aktualisiert_am = now()
           WHERE id = $1`,
          [row.id, String(sent.message_id), JSON.stringify({ chat_id: sent.chat.id, date: sent.date }), input.actorId ?? null],
        );
        await client.query(`UPDATE sebo.support_cases SET last_message_at = now(), aktualisiert_am = now() WHERE id = $1`, [row.case_id]);
        return { caseId: row.case_id, orderId: row.order_id, status: "sent", message: "Telegram-Nachricht gesendet." };
      } catch (err) {
        const message = err instanceof Error ? err.message : "Telegram Versand fehlgeschlagen";
        await client.query(
          `UPDATE sebo.support_case_messages SET status = 'failed', error_message = $2, aktualisiert_am = now() WHERE id = $1`,
          [row.id, message],
        );
        return { caseId: row.case_id, orderId: row.order_id, status: "failed", message };
      }
    }

    if (row.channel === "email") {
      if (!row.recipient_email || istPlatzhalterEmail(row.recipient_email)) {
        await client.query(
          `UPDATE sebo.support_case_messages SET status = 'failed', error_message = $2, aktualisiert_am = now() WHERE id = $1`,
          [row.id, "Keine versendbare Kunden-E-Mail vorhanden"],
        );
        return { caseId: row.case_id, orderId: row.order_id, status: "failed", message: "Keine versendbare E-Mail vorhanden." };
      }
      await client.query(
        `UPDATE sebo.support_case_messages
         SET status = 'queued', provider = 'manual-email', provider_response = $2::jsonb,
             sent_by = $3, aktualisiert_am = now()
         WHERE id = $1`,
        [row.id, JSON.stringify({ manual_required: true }), input.actorId ?? null],
      );
      await client.query(`UPDATE sebo.support_cases SET last_message_at = now(), aktualisiert_am = now() WHERE id = $1`, [row.case_id]);
      return { caseId: row.case_id, orderId: row.order_id, status: "queued", message: "E-Mail-Draft in manuelle Queue gestellt." };
    }

    await client.query(
      `UPDATE sebo.support_case_messages
       SET status = 'queued', provider = 'manual', provider_response = $2::jsonb,
           sent_by = $3, aktualisiert_am = now()
       WHERE id = $1`,
      [row.id, JSON.stringify({ manual_required: true, channel: row.channel }), input.actorId ?? null],
    );
    return { caseId: row.case_id, orderId: row.order_id, status: "queued", message: "Nachricht als manuelle Aktion vorgemerkt." };
  });
}
