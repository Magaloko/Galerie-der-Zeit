-- ---------------------------------------------------------------------------
-- Migration 103: Medusa-style Case Automation Rules / Safe Suggestions
-- ---------------------------------------------------------------------------
-- Adds transparent internal suggestions for support cases. Nothing is applied
-- automatically and no customer/provider action is triggered by this migration.

CREATE TABLE IF NOT EXISTS sebo.support_case_automation_rules (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_key        VARCHAR(120) NOT NULL UNIQUE,
    title           TEXT NOT NULL,
    category        VARCHAR(40) NOT NULL DEFAULT 'general',
    action_type     VARCHAR(40) NOT NULL CHECK (action_type IN ('set_priority','assign_owner','set_status','use_template','next_step')),
    severity        VARCHAR(16) NOT NULL DEFAULT 'info' CHECK (severity IN ('info','warn','critical')),
    confidence      NUMERIC(4,2) NOT NULL DEFAULT 0.70,
    aktiv           BOOLEAN NOT NULL DEFAULT true,
    description     TEXT,
    metadata        JSONB NOT NULL DEFAULT '{}',
    erstellt_am     TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sebo.support_case_suggestion_decisions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id         UUID NOT NULL REFERENCES sebo.support_cases(id) ON DELETE CASCADE,
    rule_key        VARCHAR(120) NOT NULL,
    decision        VARCHAR(24) NOT NULL CHECK (decision IN ('applied','dismissed')),
    decided_by      UUID,
    decided_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    note            TEXT,
    metadata        JSONB NOT NULL DEFAULT '{}',
    UNIQUE(case_id, rule_key)
);

CREATE INDEX IF NOT EXISTS idx_support_case_suggestion_decisions_case
  ON sebo.support_case_suggestion_decisions(case_id, decision, decided_at DESC);

INSERT INTO sebo.support_case_automation_rules
  (rule_key, title, category, action_type, severity, confidence, description, metadata)
VALUES
  ('case.overdue.urgent', 'Overdue Case auf urgent setzen', 'general', 'set_priority', 'critical', 0.95, 'SLA ist überschritten; Case sollte höchste Priorität bekommen.', '{"suggested_priority":"urgent"}'::jsonb),
  ('case.failed_message.next_step', 'Failed Message prüfen', 'general', 'next_step', 'warn', 0.90, 'Mindestens eine Case-Nachricht ist fehlgeschlagen; nächsten manuellen Kontaktweg prüfen.', '{"next_step":"failed_message_review"}'::jsonb),
  ('case.payment.high_priority', 'Payment Failure priorisieren', 'payment', 'set_priority', 'critical', 0.92, 'Payment-Failures blockieren Bestellabschluss und sollten high/urgent bearbeitet werden.', '{"suggested_priority":"urgent"}'::jsonb),
  ('case.return.template', 'Return Antwortbaustein nutzen', 'return', 'use_template', 'info', 0.76, 'Return Case passt zu vorhandener Antwortvorlage.', '{"template_key":"return_received"}'::jsonb),
  ('case.exchange.template', 'Exchange Antwortbaustein nutzen', 'exchange', 'use_template', 'info', 0.74, 'Exchange Case passt zu vorhandener Antwortvorlage.', '{"template_key":"exchange_update"}'::jsonb),
  ('case.claim.template', 'Claim Antwortbaustein nutzen', 'claim', 'use_template', 'warn', 0.78, 'Claim Case benötigt strukturierte Prüfung und Antwortvorlage.', '{"template_key":"claim_review"}'::jsonb),
  ('case.waiting_customer.followup', 'Waiting Customer Follow-up prüfen', 'general', 'next_step', 'info', 0.72, 'Case wartet länger auf Kundenantwort; Follow-up oder Abschluss prüfen.', '{"next_step":"waiting_customer_followup"}'::jsonb),
  ('case.unassigned.assign', 'Case zuweisen', 'general', 'assign_owner', 'warn', 0.68, 'Offener Case ist noch keinem Agent zugewiesen.', '{}'::jsonb)
ON CONFLICT (rule_key) DO UPDATE SET
  title = EXCLUDED.title,
  category = EXCLUDED.category,
  action_type = EXCLUDED.action_type,
  severity = EXCLUDED.severity,
  confidence = EXCLUDED.confidence,
  description = EXCLUDED.description,
  metadata = EXCLUDED.metadata,
  aktualisiert_am = now();

CREATE OR REPLACE VIEW sebo.support_case_safe_suggestions AS
WITH base AS (
  SELECT d.*
  FROM sebo.support_case_sla_dashboard d
  WHERE d.status NOT IN ('resolved','closed','cancelled')
), suggestions AS (
  SELECT
    b.case_id,
    r.rule_key,
    r.title,
    r.action_type,
    r.severity,
    r.confidence,
    r.description AS reason,
    (r.metadata->>'suggested_priority')::text AS suggested_priority,
    NULL::uuid AS suggested_assigned_to,
    NULL::text AS suggested_status,
    NULL::text AS suggested_template_key,
    (r.metadata->>'next_step')::text AS suggested_next_step
  FROM base b
  JOIN sebo.support_case_automation_rules r ON r.rule_key = 'case.overdue.urgent' AND r.aktiv
  WHERE b.sla_state = 'overdue' AND b.priority <> 'urgent'

  UNION ALL
  SELECT b.case_id, r.rule_key, r.title, r.action_type, r.severity, r.confidence, r.description,
         NULL, NULL::uuid, NULL, NULL, (r.metadata->>'next_step')::text
  FROM base b
  JOIN sebo.support_case_automation_rules r ON r.rule_key = 'case.failed_message.next_step' AND r.aktiv
  WHERE b.failed_message_count > 0

  UNION ALL
  SELECT b.case_id, r.rule_key, r.title, r.action_type, r.severity, r.confidence, r.description,
         (r.metadata->>'suggested_priority')::text, NULL::uuid, NULL, NULL, NULL
  FROM base b
  JOIN sebo.support_case_automation_rules r ON r.rule_key = 'case.payment.high_priority' AND r.aktiv
  WHERE b.category = 'payment' AND b.priority <> 'urgent'

  UNION ALL
  SELECT b.case_id, r.rule_key, r.title, r.action_type, r.severity, r.confidence, r.description,
         NULL, NULL::uuid, NULL, (r.metadata->>'template_key')::text, NULL
  FROM base b
  JOIN sebo.support_case_automation_rules r ON r.rule_key = 'case.return.template' AND r.aktiv
  WHERE b.category = 'return'

  UNION ALL
  SELECT b.case_id, r.rule_key, r.title, r.action_type, r.severity, r.confidence, r.description,
         NULL, NULL::uuid, NULL, (r.metadata->>'template_key')::text, NULL
  FROM base b
  JOIN sebo.support_case_automation_rules r ON r.rule_key = 'case.exchange.template' AND r.aktiv
  WHERE b.category = 'exchange'

  UNION ALL
  SELECT b.case_id, r.rule_key, r.title, r.action_type, r.severity, r.confidence, r.description,
         NULL, NULL::uuid, NULL, (r.metadata->>'template_key')::text, NULL
  FROM base b
  JOIN sebo.support_case_automation_rules r ON r.rule_key = 'case.claim.template' AND r.aktiv
  WHERE b.category = 'claim'

  UNION ALL
  SELECT b.case_id, r.rule_key, r.title, r.action_type, r.severity, r.confidence, r.description,
         NULL, NULL::uuid, NULL, NULL, (r.metadata->>'next_step')::text
  FROM base b
  JOIN sebo.support_case_automation_rules r ON r.rule_key = 'case.waiting_customer.followup' AND r.aktiv
  WHERE b.status = 'waiting_customer' AND b.updated_at < now() - interval '72 hours'

  UNION ALL
  SELECT b.case_id, r.rule_key, r.title, r.action_type, r.severity, r.confidence, r.description,
         NULL, (SELECT id FROM sebo.benutzer WHERE aktiv = true ORDER BY rolle DESC, name NULLS LAST, email LIMIT 1), NULL, NULL, NULL
  FROM base b
  JOIN sebo.support_case_automation_rules r ON r.rule_key = 'case.unassigned.assign' AND r.aktiv
  WHERE b.assigned_to IS NULL
)
SELECT
  (s.case_id::text || ':' || s.rule_key) AS suggestion_id,
  s.case_id,
  d.case_number,
  d.title AS case_title,
  d.status,
  d.priority,
  d.category,
  d.sla_state,
  d.assigned_to,
  d.assigned_name,
  d.assigned_email,
  d.customer_email,
  d.customer_name,
  d.order_id,
  d.order_number,
  s.rule_key,
  s.title,
  s.action_type,
  s.severity,
  s.confidence,
  s.reason,
  s.suggested_priority,
  s.suggested_assigned_to,
  bu.name AS suggested_assigned_name,
  bu.email AS suggested_assigned_email,
  s.suggested_status,
  s.suggested_template_key,
  s.suggested_next_step,
  d.updated_at,
  d.sla_due_at,
  d.minutes_until_due
FROM suggestions s
JOIN sebo.support_case_sla_dashboard d ON d.case_id = s.case_id
LEFT JOIN sebo.benutzer bu ON bu.id = s.suggested_assigned_to
WHERE NOT EXISTS (
  SELECT 1 FROM sebo.support_case_suggestion_decisions dec
  WHERE dec.case_id = s.case_id AND dec.rule_key = s.rule_key
);
