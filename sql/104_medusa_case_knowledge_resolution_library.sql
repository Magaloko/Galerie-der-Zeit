-- ---------------------------------------------------------------------------
-- Migration 104: Medusa-style Case Knowledge Base / Resolution Library
-- ---------------------------------------------------------------------------
-- Adds reusable internal resolution codes, knowledge articles and resolution
-- metadata on support cases. No customer/provider side effects.

CREATE TABLE IF NOT EXISTS sebo.support_case_resolution_codes (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code_key        VARCHAR(120) NOT NULL UNIQUE,
    category        VARCHAR(40) NOT NULL DEFAULT 'general',
    title           TEXT NOT NULL,
    description     TEXT,
    default_root_cause TEXT,
    default_summary TEXT,
    severity        VARCHAR(16) NOT NULL DEFAULT 'info' CHECK (severity IN ('info','warn','critical')),
    tags            TEXT[] NOT NULL DEFAULT '{}',
    aktiv           BOOLEAN NOT NULL DEFAULT true,
    erstellt_am     TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sebo.support_case_knowledge_articles (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    article_key     VARCHAR(120) NOT NULL UNIQUE,
    category        VARCHAR(40) NOT NULL DEFAULT 'general',
    title           TEXT NOT NULL,
    summary         TEXT,
    body            TEXT NOT NULL,
    resolution_code_id UUID REFERENCES sebo.support_case_resolution_codes(id) ON DELETE SET NULL,
    tags            TEXT[] NOT NULL DEFAULT '{}',
    aktiv           BOOLEAN NOT NULL DEFAULT true,
    erstellt_am     TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE sebo.support_cases
  ADD COLUMN IF NOT EXISTS resolution_code_id UUID REFERENCES sebo.support_case_resolution_codes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS root_cause TEXT,
  ADD COLUMN IF NOT EXISTS resolution_summary TEXT,
  ADD COLUMN IF NOT EXISTS resolution_recorded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS resolution_recorded_by UUID;

CREATE INDEX IF NOT EXISTS idx_support_cases_resolution_code
  ON sebo.support_cases(resolution_code_id, status, resolution_recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_case_resolution_codes_category
  ON sebo.support_case_resolution_codes(category, aktiv, aktualisiert_am DESC);
CREATE INDEX IF NOT EXISTS idx_support_case_knowledge_articles_category
  ON sebo.support_case_knowledge_articles(category, aktiv, aktualisiert_am DESC);

INSERT INTO sebo.support_case_resolution_codes
  (code_key, category, title, description, default_root_cause, default_summary, severity, tags)
VALUES
  ('payment_pending_confirmed', 'payment', 'Zahlung wartete auf Bestätigung', 'Payment war noch nicht final bestätigt oder musste intern abgeglichen werden.', 'payment_provider_delay', 'Zahlstatus geprüft und Kunden-/Bestellkontext aktualisiert.', 'warn', ARRAY['payment','provider','checkout']),
  ('payment_failed_customer_retry', 'payment', 'Zahlung fehlgeschlagen, Kunde muss erneut versuchen', 'Payment Provider hat die Zahlung abgelehnt oder Session ist abgelaufen.', 'payment_failed_or_expired', 'Kunde benötigt neuen Zahlungsversuch oder alternativen Zahlungsweg.', 'critical', ARRAY['payment','customer-action']),
  ('return_received_refund_pending', 'return', 'Retoure eingegangen, Refund offen', 'Retoure wurde erfasst, Erstattung muss geprüft oder vorbereitet werden.', 'return_refund_pending', 'Retoure dokumentiert und nächste Refund-Prüfung markiert.', 'warn', ARRAY['return','refund']),
  ('exchange_completed', 'exchange', 'Umtausch abgeschlossen', 'Exchange wurde geprüft und operativ abgeschlossen.', 'exchange_completed', 'Umtauschstatus dokumentiert und Case gelöst.', 'info', ARRAY['exchange']),
  ('claim_review_completed', 'claim', 'Claim-Prüfung abgeschlossen', 'Claim wurde bewertet und Ergebnis intern dokumentiert.', 'claim_review', 'Claim-Prüfung abgeschlossen und Entscheidung festgehalten.', 'warn', ARRAY['claim','review']),
  ('webhook_reconciled', 'webhook', 'Webhook manuell abgeglichen', 'Webhook-/Provider-Ledger wurde intern abgeglichen.', 'webhook_reconciliation', 'Webhook-Status intern abgeglichen und Case dokumentiert.', 'warn', ARRAY['webhook','ledger']),
  ('customer_no_response_closed', 'general', 'Keine Kundenantwort, Case geschlossen', 'Kunde hat nach Follow-up nicht reagiert; Case kann geschlossen werden.', 'customer_no_response', 'Case nach Wartezeit ohne Rückmeldung geschlossen.', 'info', ARRAY['waiting_customer','close']),
  ('manual_admin_resolution', 'general', 'Manuelle Admin-Lösung', 'Individuelle Lösung ohne Standardcode.', 'manual_resolution', 'Manuelle Lösung dokumentiert.', 'info', ARRAY['manual'])
ON CONFLICT (code_key) DO UPDATE SET
  category = EXCLUDED.category,
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  default_root_cause = EXCLUDED.default_root_cause,
  default_summary = EXCLUDED.default_summary,
  severity = EXCLUDED.severity,
  tags = EXCLUDED.tags,
  aktualisiert_am = now();

INSERT INTO sebo.support_case_knowledge_articles
  (article_key, category, title, summary, body, resolution_code_id, tags)
SELECT seed.article_key, seed.category, seed.title, seed.summary, seed.body, rc.id, seed.tags
FROM (
  VALUES
    ('kb.payment_failed_retry', 'payment', 'Payment Failure: neuer Zahlungsversuch', 'Check Provider Record, Bestellstatus und sende kontrollierten manuellen Hinweis.', '1. Provider Record prüfen.\n2. Order Payment Status prüfen.\n3. Falls kein Capture/Payment existiert: Kunden neuen Zahlungsweg anbieten.\n4. Case mit Payment-Failure-Code abschließen.', 'payment_failed_customer_retry', ARRAY['payment','retry']),
    ('kb.return_refund_pending', 'return', 'Retoure: Refund-Prüfung', 'Retoure, Restock und Refund-Ledger konsistent prüfen.', '1. Return Status prüfen.\n2. Restock/Inventory prüfen.\n3. Refund Record intern dokumentieren.\n4. Kundenkommunikation nur über freigegebenen Draft.', 'return_received_refund_pending', ARRAY['return','refund']),
    ('kb.webhook_reconcile', 'webhook', 'Webhook Ledger manuell abgleichen', 'Webhook-Fehler ohne Provider-Retry intern klären.', '1. Webhook Event und Provider Payload prüfen.\n2. Order/Payment/Fulfillment Zielzustand prüfen.\n3. Ledger intern als retry_requested oder resolved markieren.\n4. Case mit Reconciliation-Code abschließen.', 'webhook_reconciled', ARRAY['webhook','ledger']),
    ('kb.customer_no_response', 'general', 'Waiting Customer: Follow-up oder schließen', 'Nach Wartezeit Follow-up prüfen und danach kontrolliert schließen.', '1. Letzte Nachricht prüfen.\n2. Falls sinnvoll Draft-Follow-up erstellen.\n3. Nach Wartezeit ohne Antwort Case schließen.\n4. Resolution dokumentieren.', 'customer_no_response_closed', ARRAY['waiting_customer','followup'])
) AS seed(article_key, category, title, summary, body, code_key, tags)
JOIN sebo.support_case_resolution_codes rc ON rc.code_key = seed.code_key
ON CONFLICT (article_key) DO UPDATE SET
  category = EXCLUDED.category,
  title = EXCLUDED.title,
  summary = EXCLUDED.summary,
  body = EXCLUDED.body,
  resolution_code_id = EXCLUDED.resolution_code_id,
  tags = EXCLUDED.tags,
  aktualisiert_am = now();

CREATE OR REPLACE VIEW sebo.support_case_resolution_library_stats AS
SELECT
  rc.id AS resolution_code_id,
  rc.code_key,
  rc.category,
  rc.title,
  rc.severity,
  rc.tags,
  COUNT(sc.id)::int AS total_cases,
  COUNT(sc.id) FILTER (WHERE sc.status IN ('resolved','closed'))::int AS resolved_cases,
  COUNT(sc.id) FILTER (WHERE sc.status NOT IN ('resolved','closed','cancelled'))::int AS still_open_cases,
  MAX(sc.resolution_recorded_at)::text AS last_used_at,
  COALESCE((SELECT COUNT(*)::int FROM sebo.support_case_knowledge_articles ka WHERE ka.resolution_code_id = rc.id AND ka.aktiv), 0)::int AS article_count
FROM sebo.support_case_resolution_codes rc
LEFT JOIN sebo.support_cases sc ON sc.resolution_code_id = rc.id
GROUP BY rc.id, rc.code_key, rc.category, rc.title, rc.severity, rc.tags;
