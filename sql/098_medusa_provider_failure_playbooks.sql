-- ---------------------------------------------------------------------------
-- Migration 098: Medusa-style Provider Failure Playbooks
-- ---------------------------------------------------------------------------
-- Adds internal resolution metadata and provider/event failure runbooks.
-- No external provider retry/refund/capture is executed by this migration.

ALTER TABLE sebo.webhook_events
  ADD COLUMN IF NOT EXISTS retry_count INTEGER NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
  ADD COLUMN IF NOT EXISTS last_retry_requested_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS resolution_status VARCHAR(24) NOT NULL DEFAULT 'open'
    CHECK (resolution_status IN ('open','retry_requested','resolved','ignored')),
  ADD COLUMN IF NOT EXISTS resolution_note TEXT,
  ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS resolved_by UUID;

ALTER TABLE sebo.payment_provider_records
  ADD COLUMN IF NOT EXISTS resolution_status VARCHAR(24) NOT NULL DEFAULT 'open'
    CHECK (resolution_status IN ('open','retry_requested','resolved','ignored')),
  ADD COLUMN IF NOT EXISTS resolution_note TEXT,
  ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS resolved_by UUID;

CREATE INDEX IF NOT EXISTS idx_webhook_events_resolution
  ON sebo.webhook_events(resolution_status, status, processed_am DESC);
CREATE INDEX IF NOT EXISTS idx_payment_provider_records_resolution
  ON sebo.payment_provider_records(resolution_status, status, erstellt_am DESC);

CREATE TABLE IF NOT EXISTS sebo.commerce_failure_playbooks (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    playbook_key    VARCHAR(120) NOT NULL UNIQUE,
    event_kind      VARCHAR(40) NOT NULL,
    provider        VARCHAR(80),
    event_type      VARCHAR(80),
    status          VARCHAR(40),
    severity        VARCHAR(20) NOT NULL DEFAULT 'warn'
                    CHECK (severity IN ('info','warn','critical')),
    title           TEXT NOT NULL,
    summary         TEXT NOT NULL,
    steps           JSONB NOT NULL DEFAULT '[]'::jsonb,
    recommended_action TEXT NOT NULL,
    aktiv           BOOLEAN NOT NULL DEFAULT true,
    metadata        JSONB NOT NULL DEFAULT '{}',
    erstellt_am     TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_commerce_failure_playbooks_match
  ON sebo.commerce_failure_playbooks(event_kind, provider, event_type, status, aktiv);

INSERT INTO sebo.commerce_failure_playbooks
  (playbook_key, event_kind, provider, event_type, status, severity, title, summary, steps, recommended_action, metadata)
VALUES
  ('webhook.processing.generic', 'webhook', NULL, NULL, 'processing', 'warn',
   'Webhook hängt in processing',
   'Provider-Event wurde reserviert, aber nicht final verarbeitet. Externe Provider werden nicht automatisch erneut kontaktiert.',
   '["Order-Link prüfen", "Provider Dashboard / Logs prüfen", "Wenn Side Effects nicht gelaufen sind: Retry intern anfordern", "Wenn manuell gelöst: als resolved markieren"]'::jsonb,
   'Retry intern anfordern oder resolved markieren', '{"source":"migration_098"}'::jsonb),
  ('webhook.stripe.processing', 'webhook', 'stripe', NULL, 'processing', 'critical',
   'Stripe Webhook prüfen',
   'Stripe Event ist nicht processed. Erst Provider-Signatur/Stripe Dashboard prüfen, dann Retry/Resolve entscheiden.',
   '["Stripe Dashboard Event öffnen", "Payment Intent / Checkout Session mit Order abgleichen", "Keine doppelten Side Effects auslösen", "Bei sicherem Bedarf Retry intern anfordern", "Nach manueller Korrektur resolved markieren"]'::jsonb,
   'Stripe Event prüfen und intern retry/resolve setzen', '{"source":"migration_098"}'::jsonb),
  ('webhook.kaspi.processing', 'webhook', 'kaspi', NULL, 'processing', 'critical',
   'Kaspi Webhook prüfen',
   'Kaspi Payment Update hängt offen. Manuell mit Kaspi-Referenz und Order-Zahlstatus abgleichen.',
   '["Kaspi Referenz prüfen", "Order payment_status prüfen", "Bei bezahlter Order Payment als paid markieren", "Webhook nur nach Abgleich retry/resolve setzen"]'::jsonb,
   'Kaspi Zahlung abgleichen', '{"source":"migration_098"}'::jsonb),
  ('payment.failed.generic', 'payment', NULL, NULL, 'failed', 'critical',
   'Payment Provider Failure',
   'Provider Record meldet failed. Keine automatische Belastung/Erstattung auslösen.',
   '["Provider Reference prüfen", "Order-Zahlstatus und Kundenkommunikation prüfen", "Falls Kunde erneut zahlen soll: neuen Zahlungsweg senden", "Falls manuell gelöst: resolved markieren"]'::jsonb,
   'Payment Failure analysieren und resolved dokumentieren', '{"source":"migration_098"}'::jsonb),
  ('payment.cancelled.generic', 'payment', NULL, NULL, 'cancelled', 'warn',
   'Payment Provider Cancelled',
   'Payment wurde abgebrochen oder vom Provider storniert.',
   '["Order-Zahlstatus prüfen", "Kunde ggf. kontaktieren", "Keine Order als paid markieren ohne Nachweis", "Resolved/ignored dokumentieren"]'::jsonb,
   'Payment Cancelled prüfen', '{"source":"migration_098"}'::jsonb)
ON CONFLICT (playbook_key) DO NOTHING;

CREATE OR REPLACE VIEW sebo.commerce_failure_playbook_queue AS
WITH webhook_failures AS (
  SELECT
    ('webhook:' || we.provider || ':' || we.event_id) AS failure_id,
    'webhook'::varchar(40) AS event_kind,
    COALESCE(we.event_type, 'webhook')::varchar(80) AS event_type,
    we.status::varchar(40) AS status,
    CASE WHEN we.status <> 'processed' AND we.processed_am < now() - interval '30 minutes' THEN 'critical' ELSE 'warn' END::varchar(20) AS severity,
    we.provider::varchar(80) AS provider,
    we.order_id,
    o.order_number,
    we.event_id::text AS ref_id,
    NULL::integer AS amount_cents,
    o.waehrung,
    we.resolution_status,
    we.resolution_note,
    we.retry_count,
    we.last_retry_requested_at,
    we.processed_am AS created_at,
    we.processed_am + interval '15 minutes' AS due_at,
    COALESCE(pb_exact.playbook_key, pb_provider.playbook_key, pb_generic.playbook_key) AS playbook_key,
    COALESCE(pb_exact.title, pb_provider.title, pb_generic.title, 'Webhook Failure') AS playbook_title,
    COALESCE(pb_exact.summary, pb_provider.summary, pb_generic.summary, 'Webhook needs manual review') AS playbook_summary,
    COALESCE(pb_exact.steps, pb_provider.steps, pb_generic.steps, '[]'::jsonb) AS playbook_steps,
    COALESCE(pb_exact.recommended_action, pb_provider.recommended_action, pb_generic.recommended_action, 'Review and resolve') AS recommended_action
  FROM sebo.webhook_events we
  LEFT JOIN sebo.orders o ON o.id = we.order_id
  LEFT JOIN sebo.commerce_failure_playbooks pb_exact
    ON pb_exact.aktiv = true AND pb_exact.event_kind = 'webhook' AND pb_exact.provider = we.provider AND pb_exact.event_type = we.event_type AND pb_exact.status = we.status
  LEFT JOIN sebo.commerce_failure_playbooks pb_provider
    ON pb_provider.aktiv = true AND pb_provider.event_kind = 'webhook' AND pb_provider.provider = we.provider AND pb_provider.event_type IS NULL AND pb_provider.status = we.status
  LEFT JOIN sebo.commerce_failure_playbooks pb_generic
    ON pb_generic.aktiv = true AND pb_generic.event_kind = 'webhook' AND pb_generic.provider IS NULL AND pb_generic.event_type IS NULL AND pb_generic.status = we.status
  WHERE we.status <> 'processed'
    AND we.resolution_status <> 'resolved'
),
payment_failures AS (
  SELECT
    ('payment:' || ppr.id::text) AS failure_id,
    'payment'::varchar(40) AS event_kind,
    ppr.event_type::varchar(80) AS event_type,
    ppr.status::varchar(40) AS status,
    CASE WHEN ppr.status = 'failed' THEN 'critical' ELSE 'warn' END::varchar(20) AS severity,
    ppr.provider::varchar(80) AS provider,
    ppr.order_id,
    o.order_number,
    ppr.id::text AS ref_id,
    ppr.amount_cents,
    ppr.waehrung,
    ppr.resolution_status,
    ppr.resolution_note,
    0::integer AS retry_count,
    NULL::timestamptz AS last_retry_requested_at,
    ppr.erstellt_am AS created_at,
    ppr.erstellt_am + interval '1 hour' AS due_at,
    COALESCE(pb_exact.playbook_key, pb_provider.playbook_key, pb_generic.playbook_key) AS playbook_key,
    COALESCE(pb_exact.title, pb_provider.title, pb_generic.title, 'Payment Failure') AS playbook_title,
    COALESCE(pb_exact.summary, pb_provider.summary, pb_generic.summary, 'Payment failure needs manual review') AS playbook_summary,
    COALESCE(pb_exact.steps, pb_provider.steps, pb_generic.steps, '[]'::jsonb) AS playbook_steps,
    COALESCE(pb_exact.recommended_action, pb_provider.recommended_action, pb_generic.recommended_action, 'Review and resolve') AS recommended_action
  FROM sebo.payment_provider_records ppr
  JOIN sebo.orders o ON o.id = ppr.order_id
  LEFT JOIN sebo.commerce_failure_playbooks pb_exact
    ON pb_exact.aktiv = true AND pb_exact.event_kind = 'payment' AND pb_exact.provider = ppr.provider AND pb_exact.event_type = ppr.event_type AND pb_exact.status = ppr.status
  LEFT JOIN sebo.commerce_failure_playbooks pb_provider
    ON pb_provider.aktiv = true AND pb_provider.event_kind = 'payment' AND pb_provider.provider = ppr.provider AND pb_provider.event_type IS NULL AND pb_provider.status = ppr.status
  LEFT JOIN sebo.commerce_failure_playbooks pb_generic
    ON pb_generic.aktiv = true AND pb_generic.event_kind = 'payment' AND pb_generic.provider IS NULL AND pb_generic.event_type IS NULL AND pb_generic.status = ppr.status
  WHERE ppr.status IN ('failed','cancelled')
    AND ppr.resolution_status <> 'resolved'
)
SELECT * FROM webhook_failures
UNION ALL
SELECT * FROM payment_failures;
