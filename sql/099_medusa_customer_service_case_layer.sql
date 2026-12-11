-- ---------------------------------------------------------------------------
-- Migration 099: Medusa-style Customer Service Case Layer
-- ---------------------------------------------------------------------------
-- Adds a support-case layer over orders, returns, claims, exchanges, payment
-- provider failures and webhook failures. Existing commerce behavior unchanged.

CREATE TABLE IF NOT EXISTS sebo.support_cases (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_number     BIGSERIAL UNIQUE,
    status          VARCHAR(24) NOT NULL DEFAULT 'open'
                    CHECK (status IN ('open','pending','waiting_customer','resolved','closed','cancelled')),
    priority        VARCHAR(16) NOT NULL DEFAULT 'normal'
                    CHECK (priority IN ('low','normal','high','urgent')),
    category        VARCHAR(40) NOT NULL DEFAULT 'general'
                    CHECK (category IN ('general','order','payment','fulfillment','return','exchange','claim','webhook')),
    title           TEXT NOT NULL,
    description     TEXT,
    customer_id     UUID REFERENCES sebo.customers(id) ON DELETE SET NULL,
    customer_email  TEXT,
    customer_name   TEXT,
    order_id        UUID REFERENCES sebo.orders(id) ON DELETE SET NULL,
    source_type     VARCHAR(50),
    source_id       TEXT,
    assigned_to     UUID,
    last_message_at TIMESTAMPTZ,
    resolved_at     TIMESTAMPTZ,
    closed_at       TIMESTAMPTZ,
    metadata        JSONB NOT NULL DEFAULT '{}',
    erstellt_von    UUID,
    erstellt_am     TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(source_type, source_id)
);

CREATE INDEX IF NOT EXISTS idx_support_cases_status_priority
  ON sebo.support_cases(status, priority, aktualisiert_am DESC);
CREATE INDEX IF NOT EXISTS idx_support_cases_order
  ON sebo.support_cases(order_id, status);
CREATE INDEX IF NOT EXISTS idx_support_cases_customer
  ON sebo.support_cases(customer_id, customer_email);

CREATE TABLE IF NOT EXISTS sebo.support_case_notes (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id         UUID NOT NULL REFERENCES sebo.support_cases(id) ON DELETE CASCADE,
    note_type       VARCHAR(24) NOT NULL DEFAULT 'internal'
                    CHECK (note_type IN ('internal','customer','system')),
    body            TEXT NOT NULL,
    metadata        JSONB NOT NULL DEFAULT '{}',
    erstellt_von    UUID,
    erstellt_am     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_support_case_notes_case
  ON sebo.support_case_notes(case_id, erstellt_am DESC);

CREATE OR REPLACE VIEW sebo.customer_service_case_inbox AS
WITH case_rows AS (
  SELECT
    ('case:' || sc.id::text) AS inbox_id,
    sc.id AS case_id,
    true AS persisted,
    sc.case_number,
    sc.status,
    sc.priority,
    sc.category,
    sc.title,
    sc.description AS detail,
    sc.customer_id,
    sc.customer_email,
    sc.customer_name,
    sc.order_id,
    o.order_number,
    sc.source_type,
    sc.source_id,
    sc.assigned_to,
    sc.last_message_at,
    sc.resolved_at,
    sc.closed_at,
    COALESCE((SELECT COUNT(*)::int FROM sebo.support_case_notes n WHERE n.case_id = sc.id), 0)::int AS note_count,
    sc.erstellt_am AS created_at,
    sc.aktualisiert_am AS updated_at,
    CASE sc.priority WHEN 'urgent' THEN 100 WHEN 'high' THEN 80 WHEN 'normal' THEN 50 ELSE 20 END AS sort_priority
  FROM sebo.support_cases sc
  LEFT JOIN sebo.orders o ON o.id = sc.order_id
),
return_candidates AS (
  SELECT
    ('candidate:return:' || rr.id::text) AS inbox_id,
    NULL::uuid AS case_id,
    false AS persisted,
    NULL::bigint AS case_number,
    'open'::varchar(24) AS status,
    CASE WHEN rr.erstellt_am < now() - interval '72 hours' THEN 'high' ELSE 'normal' END::varchar(16) AS priority,
    'return'::varchar(40) AS category,
    ('Return ' || rr.status)::text AS title,
    COALESCE(rr.reason, 'Return Request bearbeiten')::text AS detail,
    o.customer_id,
    o.customer_email,
    o.customer_name,
    rr.order_id,
    o.order_number,
    'return_request'::varchar(50) AS source_type,
    rr.id::text AS source_id,
    NULL::uuid AS assigned_to,
    NULL::timestamptz AS last_message_at,
    NULL::timestamptz AS resolved_at,
    NULL::timestamptz AS closed_at,
    0::int AS note_count,
    rr.erstellt_am AS created_at,
    rr.aktualisiert_am AS updated_at,
    CASE WHEN rr.erstellt_am < now() - interval '72 hours' THEN 80 ELSE 50 END AS sort_priority
  FROM sebo.return_requests rr
  JOIN sebo.orders o ON o.id = rr.order_id
  WHERE rr.status NOT IN ('refunded','rejected','cancelled')
    AND NOT EXISTS (SELECT 1 FROM sebo.support_cases sc WHERE sc.source_type = 'return_request' AND sc.source_id = rr.id::text)
),
exchange_candidates AS (
  SELECT
    ('candidate:exchange:' || ex.id::text),
    NULL::uuid,
    false,
    NULL::bigint,
    'open'::varchar(24),
    CASE WHEN ex.erstellt_am < now() - interval '72 hours' THEN 'high' ELSE 'normal' END::varchar(16),
    'exchange'::varchar(40),
    ('Exchange ' || ex.status)::text,
    COALESCE(ex.requested_replacement, ex.reason, 'Exchange Request bearbeiten')::text,
    o.customer_id,
    o.customer_email,
    o.customer_name,
    ex.order_id,
    o.order_number,
    'exchange_request'::varchar(50),
    ex.id::text,
    NULL::uuid,
    NULL::timestamptz,
    NULL::timestamptz,
    NULL::timestamptz,
    0::int,
    ex.erstellt_am,
    ex.aktualisiert_am,
    CASE WHEN ex.erstellt_am < now() - interval '72 hours' THEN 75 ELSE 45 END
  FROM sebo.exchange_requests ex
  JOIN sebo.orders o ON o.id = ex.order_id
  WHERE ex.status NOT IN ('completed','rejected','cancelled')
    AND NOT EXISTS (SELECT 1 FROM sebo.support_cases sc WHERE sc.source_type = 'exchange_request' AND sc.source_id = ex.id::text)
),
claim_candidates AS (
  SELECT
    ('candidate:claim:' || cl.id::text),
    NULL::uuid,
    false,
    NULL::bigint,
    'open'::varchar(24),
    CASE WHEN cl.erstellt_am < now() - interval '72 hours' THEN 'high' ELSE 'normal' END::varchar(16),
    'claim'::varchar(40),
    ('Claim ' || cl.claim_type || ' · ' || cl.status)::text,
    COALESCE(cl.description, cl.resolution, 'Claim bearbeiten')::text,
    o.customer_id,
    o.customer_email,
    o.customer_name,
    cl.order_id,
    o.order_number,
    'claim_request'::varchar(50),
    cl.id::text,
    NULL::uuid,
    NULL::timestamptz,
    NULL::timestamptz,
    NULL::timestamptz,
    0::int,
    cl.erstellt_am,
    cl.aktualisiert_am,
    CASE WHEN cl.erstellt_am < now() - interval '72 hours' THEN 75 ELSE 45 END
  FROM sebo.claim_requests cl
  JOIN sebo.orders o ON o.id = cl.order_id
  WHERE cl.status NOT IN ('rejected','closed')
    AND NOT EXISTS (SELECT 1 FROM sebo.support_cases sc WHERE sc.source_type = 'claim_request' AND sc.source_id = cl.id::text)
),
payment_candidates AS (
  SELECT
    ('candidate:payment:' || ppr.id::text),
    NULL::uuid,
    false,
    NULL::bigint,
    'open'::varchar(24),
    CASE WHEN ppr.status = 'failed' THEN 'urgent' ELSE 'high' END::varchar(16),
    'payment'::varchar(40),
    ('Payment ' || ppr.status || ' · ' || ppr.provider)::text,
    (ppr.event_type || COALESCE(' · ' || ppr.provider_reference, ''))::text,
    o.customer_id,
    o.customer_email,
    o.customer_name,
    ppr.order_id,
    o.order_number,
    'payment_provider_record'::varchar(50),
    ppr.id::text,
    NULL::uuid,
    NULL::timestamptz,
    NULL::timestamptz,
    NULL::timestamptz,
    0::int,
    ppr.erstellt_am,
    ppr.aktualisiert_am,
    CASE WHEN ppr.status = 'failed' THEN 95 ELSE 70 END
  FROM sebo.payment_provider_records ppr
  JOIN sebo.orders o ON o.id = ppr.order_id
  WHERE ppr.status IN ('failed','cancelled')
    AND COALESCE(ppr.resolution_status, 'open') NOT IN ('resolved','ignored')
    AND NOT EXISTS (SELECT 1 FROM sebo.support_cases sc WHERE sc.source_type = 'payment_provider_record' AND sc.source_id = ppr.id::text)
),
webhook_candidates AS (
  SELECT
    ('candidate:webhook:' || we.provider || ':' || we.event_id),
    NULL::uuid,
    false,
    NULL::bigint,
    'open'::varchar(24),
    CASE WHEN we.processed_am < now() - interval '30 minutes' THEN 'urgent' ELSE 'high' END::varchar(16),
    'webhook'::varchar(40),
    (we.provider || ' webhook ' || we.status)::text,
    (COALESCE(we.event_type, 'webhook') || ' · ' || we.event_id)::text,
    o.customer_id,
    o.customer_email,
    o.customer_name,
    we.order_id,
    o.order_number,
    'webhook_event'::varchar(50),
    (we.provider || ':' || we.event_id)::text,
    NULL::uuid,
    NULL::timestamptz,
    NULL::timestamptz,
    NULL::timestamptz,
    0::int,
    we.processed_am,
    we.processed_am,
    CASE WHEN we.processed_am < now() - interval '30 minutes' THEN 98 ELSE 70 END
  FROM sebo.webhook_events we
  LEFT JOIN sebo.orders o ON o.id = we.order_id
  WHERE we.status <> 'processed'
    AND COALESCE(we.resolution_status, 'open') <> 'resolved'
    AND NOT EXISTS (SELECT 1 FROM sebo.support_cases sc WHERE sc.source_type = 'webhook_event' AND sc.source_id = (we.provider || ':' || we.event_id))
)
SELECT * FROM case_rows
UNION ALL SELECT * FROM return_candidates
UNION ALL SELECT * FROM exchange_candidates
UNION ALL SELECT * FROM claim_candidates
UNION ALL SELECT * FROM payment_candidates
UNION ALL SELECT * FROM webhook_candidates;
