-- ---------------------------------------------------------------------------
-- Migration 102: Medusa-style Case SLA / Workload Dashboard
-- ---------------------------------------------------------------------------
-- Adds internal SLA/workload metadata for support cases. No automations,
-- notifications or customer-visible changes are triggered here.

ALTER TABLE sebo.support_cases
  ADD COLUMN IF NOT EXISTS sla_due_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS first_response_due_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_agent_response_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS escalated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS escalation_reason TEXT;

UPDATE sebo.support_cases
SET sla_due_at = CASE priority
    WHEN 'urgent' THEN erstellt_am + interval '4 hours'
    WHEN 'high' THEN erstellt_am + interval '24 hours'
    WHEN 'normal' THEN erstellt_am + interval '72 hours'
    ELSE erstellt_am + interval '7 days'
  END,
  first_response_due_at = CASE priority
    WHEN 'urgent' THEN erstellt_am + interval '1 hour'
    WHEN 'high' THEN erstellt_am + interval '4 hours'
    WHEN 'normal' THEN erstellt_am + interval '24 hours'
    ELSE erstellt_am + interval '48 hours'
  END
WHERE sla_due_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_support_cases_sla_due
  ON sebo.support_cases(status, sla_due_at, priority);
CREATE INDEX IF NOT EXISTS idx_support_cases_assigned_sla
  ON sebo.support_cases(assigned_to, status, sla_due_at);

CREATE OR REPLACE VIEW sebo.support_case_sla_dashboard AS
SELECT
  sc.id AS case_id,
  sc.case_number,
  sc.status,
  sc.priority,
  sc.category,
  sc.title,
  sc.customer_email,
  sc.customer_name,
  sc.order_id,
  o.order_number,
  sc.source_type,
  sc.source_id,
  sc.assigned_to,
  b.name AS assigned_name,
  b.email AS assigned_email,
  sc.sla_due_at,
  sc.first_response_due_at,
  sc.last_agent_response_at,
  sc.escalated_at,
  sc.escalation_reason,
  sc.erstellt_am AS created_at,
  sc.aktualisiert_am AS updated_at,
  EXTRACT(EPOCH FROM (now() - sc.erstellt_am)) / 3600.0 AS age_hours,
  CASE
    WHEN sc.status IN ('resolved','closed','cancelled') THEN 'closed'
    WHEN sc.status = 'waiting_customer' THEN 'waiting_customer'
    WHEN sc.sla_due_at IS NOT NULL AND sc.sla_due_at < now() THEN 'overdue'
    WHEN sc.sla_due_at IS NOT NULL AND sc.sla_due_at <= now() + interval '24 hours' THEN 'due_soon'
    ELSE 'on_track'
  END AS sla_state,
  CASE WHEN sc.sla_due_at IS NULL THEN NULL ELSE floor(EXTRACT(EPOCH FROM (sc.sla_due_at - now())) / 60)::int END AS minutes_until_due,
  COALESCE((SELECT COUNT(*)::int FROM sebo.support_case_notes n WHERE n.case_id = sc.id), 0)::int AS note_count,
  COALESCE((SELECT COUNT(*)::int FROM sebo.support_case_messages m WHERE m.case_id = sc.id), 0)::int AS message_count,
  COALESCE((SELECT COUNT(*)::int FROM sebo.support_case_messages m WHERE m.case_id = sc.id AND m.status = 'draft'), 0)::int AS draft_count,
  COALESCE((SELECT COUNT(*)::int FROM sebo.support_case_messages m WHERE m.case_id = sc.id AND m.status = 'failed'), 0)::int AS failed_message_count
FROM sebo.support_cases sc
LEFT JOIN sebo.orders o ON o.id = sc.order_id
LEFT JOIN sebo.benutzer b ON b.id = sc.assigned_to;
