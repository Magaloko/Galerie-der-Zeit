-- ---------------------------------------------------------------------------
-- Migration 105: Medusa-style Case Reporting / Insights
-- ---------------------------------------------------------------------------
-- Adds read-only reporting views for support cases. No writes, no automation,
-- no provider/customer side effects.

CREATE OR REPLACE VIEW sebo.support_case_insights_summary AS
SELECT
  COUNT(*)::int AS total_cases,
  COUNT(*) FILTER (WHERE sc.status NOT IN ('resolved','closed','cancelled'))::int AS open_cases,
  COUNT(*) FILTER (WHERE sc.status IN ('resolved','closed'))::int AS resolved_cases,
  COUNT(*) FILTER (WHERE sc.status = 'waiting_customer')::int AS waiting_customer_cases,
  COUNT(*) FILTER (WHERE sc.priority = 'urgent')::int AS urgent_cases,
  COUNT(*) FILTER (WHERE d.sla_state = 'overdue')::int AS overdue_cases,
  COUNT(*) FILTER (WHERE d.sla_state = 'due_soon')::int AS due_soon_cases,
  COUNT(*) FILTER (WHERE sc.assigned_to IS NULL AND sc.status NOT IN ('resolved','closed','cancelled'))::int AS unassigned_open_cases,
  COUNT(*) FILTER (WHERE sc.resolution_code_id IS NULL AND sc.status IN ('resolved','closed'))::int AS resolved_without_code,
  COUNT(*) FILTER (WHERE sc.resolution_code_id IS NOT NULL)::int AS cases_with_resolution_code,
  COALESCE((SELECT COUNT(*)::int FROM sebo.support_case_safe_suggestions), 0)::int AS open_suggestions,
  COALESCE((SELECT COUNT(*)::int FROM sebo.support_case_messages WHERE status = 'draft'), 0)::int AS draft_messages,
  COALESCE((SELECT COUNT(*)::int FROM sebo.support_case_messages WHERE status = 'failed'), 0)::int AS failed_messages,
  ROUND(AVG(EXTRACT(EPOCH FROM (COALESCE(sc.resolved_at, sc.closed_at, now()) - sc.erstellt_am)) / 3600.0) FILTER (WHERE sc.status IN ('resolved','closed')), 1)::float AS avg_resolution_hours,
  ROUND(AVG(d.age_hours) FILTER (WHERE sc.status NOT IN ('resolved','closed','cancelled'))::numeric, 1)::float AS avg_open_age_hours
FROM sebo.support_cases sc
LEFT JOIN sebo.support_case_sla_dashboard d ON d.case_id = sc.id;

CREATE OR REPLACE VIEW sebo.support_case_category_insights AS
SELECT
  sc.category,
  COUNT(*)::int AS total_cases,
  COUNT(*) FILTER (WHERE sc.status NOT IN ('resolved','closed','cancelled'))::int AS open_cases,
  COUNT(*) FILTER (WHERE d.sla_state = 'overdue')::int AS overdue_cases,
  COUNT(*) FILTER (WHERE d.sla_state = 'due_soon')::int AS due_soon_cases,
  COUNT(*) FILTER (WHERE sc.priority = 'urgent')::int AS urgent_cases,
  COUNT(*) FILTER (WHERE sc.resolution_code_id IS NULL AND sc.status IN ('resolved','closed'))::int AS resolved_without_code,
  ROUND(AVG(d.age_hours) FILTER (WHERE sc.status NOT IN ('resolved','closed','cancelled'))::numeric, 1)::float AS avg_open_age_hours,
  MAX(sc.aktualisiert_am)::text AS last_activity_at
FROM sebo.support_cases sc
LEFT JOIN sebo.support_case_sla_dashboard d ON d.case_id = sc.id
GROUP BY sc.category;

CREATE OR REPLACE VIEW sebo.support_case_weekly_insights AS
SELECT
  date_trunc('week', sc.erstellt_am)::date AS week_start,
  COUNT(*)::int AS created_cases,
  COUNT(*) FILTER (WHERE sc.status IN ('resolved','closed'))::int AS resolved_cases,
  COUNT(*) FILTER (WHERE sc.priority IN ('urgent','high'))::int AS high_priority_cases,
  COUNT(*) FILTER (WHERE sc.category = 'payment')::int AS payment_cases,
  COUNT(*) FILTER (WHERE sc.category IN ('return','exchange','claim'))::int AS aftersales_cases,
  ROUND(AVG(EXTRACT(EPOCH FROM (COALESCE(sc.resolved_at, sc.closed_at, now()) - sc.erstellt_am)) / 3600.0) FILTER (WHERE sc.status IN ('resolved','closed')), 1)::float AS avg_resolution_hours
FROM sebo.support_cases sc
GROUP BY date_trunc('week', sc.erstellt_am)::date;

CREATE OR REPLACE VIEW sebo.support_case_agent_insights AS
SELECT
  sc.assigned_to,
  COALESCE(b.name, 'Unassigned') AS assigned_name,
  b.email AS assigned_email,
  COUNT(*) FILTER (WHERE sc.status NOT IN ('resolved','closed','cancelled'))::int AS open_cases,
  COUNT(*) FILTER (WHERE d.sla_state = 'overdue')::int AS overdue_cases,
  COUNT(*) FILTER (WHERE d.sla_state = 'due_soon')::int AS due_soon_cases,
  COUNT(*) FILTER (WHERE sc.priority = 'urgent' AND sc.status NOT IN ('resolved','closed','cancelled'))::int AS urgent_cases,
  COUNT(*) FILTER (WHERE sc.status IN ('resolved','closed'))::int AS resolved_cases,
  ROUND(AVG(d.age_hours) FILTER (WHERE sc.status NOT IN ('resolved','closed','cancelled'))::numeric, 1)::float AS avg_open_age_hours
FROM sebo.support_cases sc
LEFT JOIN sebo.support_case_sla_dashboard d ON d.case_id = sc.id
LEFT JOIN sebo.benutzer b ON b.id = sc.assigned_to
GROUP BY sc.assigned_to, b.name, b.email;

CREATE OR REPLACE VIEW sebo.support_case_resolution_insights AS
SELECT
  COALESCE(rc.code_key, 'unclassified') AS code_key,
  COALESCE(rc.title, 'Unclassified') AS title,
  COALESCE(rc.category, sc.category, 'general') AS category,
  COALESCE(sc.root_cause, rc.default_root_cause, 'unclassified') AS root_cause,
  COUNT(sc.id)::int AS total_cases,
  COUNT(sc.id) FILTER (WHERE sc.status NOT IN ('resolved','closed','cancelled'))::int AS still_open_cases,
  COUNT(sc.id) FILTER (WHERE sc.status IN ('resolved','closed'))::int AS resolved_cases,
  MAX(sc.resolution_recorded_at)::text AS last_resolution_at,
  ROUND(AVG(EXTRACT(EPOCH FROM (COALESCE(sc.resolved_at, sc.closed_at, now()) - sc.erstellt_am)) / 3600.0) FILTER (WHERE sc.status IN ('resolved','closed')), 1)::float AS avg_resolution_hours
FROM sebo.support_cases sc
LEFT JOIN sebo.support_case_resolution_codes rc ON rc.id = sc.resolution_code_id
GROUP BY COALESCE(rc.code_key, 'unclassified'), COALESCE(rc.title, 'Unclassified'), COALESCE(rc.category, sc.category, 'general'), COALESCE(sc.root_cause, rc.default_root_cause, 'unclassified');
