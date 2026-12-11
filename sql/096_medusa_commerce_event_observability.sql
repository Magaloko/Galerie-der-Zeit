-- ---------------------------------------------------------------------------
-- Migration 096: Medusa-style Commerce Event Observability
-- ---------------------------------------------------------------------------
-- Read-only unified event stream over existing commerce/audit tables.
-- No behavior changes: this only exposes operational observability data.

CREATE OR REPLACE VIEW sebo.commerce_event_stream AS
SELECT
  ('webhook:' || we.provider || ':' || we.event_id) AS event_id,
  'webhook'::varchar(40) AS event_kind,
  COALESCE(we.event_type, 'webhook')::varchar(80) AS event_type,
  we.status::varchar(40) AS status,
  CASE WHEN we.status = 'processed' THEN 'info' ELSE 'warn' END::varchar(20) AS severity,
  we.order_id,
  we.event_id::text AS ref_id,
  we.provider::varchar(80) AS provider,
  'system'::text AS actor,
  NULL::integer AS amount_cents,
  NULL::char(3) AS waehrung,
  (we.provider || ' webhook')::text AS title,
  (COALESCE(we.event_type, 'webhook') || ' · ' || we.event_id)::text AS detail,
  we.processed_am AS created_at
FROM sebo.webhook_events we

UNION ALL
SELECT
  ('payment:' || ppr.id::text) AS event_id,
  'payment'::varchar(40) AS event_kind,
  ppr.event_type::varchar(80) AS event_type,
  ppr.status::varchar(40) AS status,
  CASE WHEN ppr.status IN ('failed','cancelled') THEN 'warn' ELSE 'info' END::varchar(20) AS severity,
  ppr.order_id,
  ppr.id::text AS ref_id,
  ppr.provider::varchar(80) AS provider,
  'system'::text AS actor,
  ppr.amount_cents,
  ppr.waehrung,
  (ppr.provider || ' · ' || ppr.event_type)::text AS title,
  (ppr.direction || ' · ' || ppr.status || COALESCE(' · ' || ppr.provider_reference, ''))::text AS detail,
  ppr.erstellt_am AS created_at
FROM sebo.payment_provider_records ppr

UNION ALL
SELECT
  ('fulfillment:' || f.id::text),
  'fulfillment'::varchar(40),
  'fulfillment_' || f.status,
  f.status::varchar(40),
  'info'::varchar(20),
  f.order_id,
  f.id::text,
  f.provider::varchar(80),
  'admin'::text,
  NULL::integer,
  NULL::char(3),
  ('Fulfillment ' || f.status)::text,
  (f.provider || COALESCE(' · ' || f.tracking_nummer, ''))::text,
  f.erstellt_am
FROM sebo.fulfillments f

UNION ALL
SELECT
  ('return:' || rr.id::text),
  'return'::varchar(40),
  'return_' || rr.status,
  rr.status::varchar(40),
  CASE WHEN rr.status IN ('rejected','cancelled') THEN 'warn' ELSE 'info' END::varchar(20),
  rr.order_id,
  rr.id::text,
  NULL::varchar(80),
  'admin'::text,
  rr.refund_cents,
  o.waehrung,
  ('Return ' || rr.status)::text,
  rr.reason,
  rr.erstellt_am
FROM sebo.return_requests rr
LEFT JOIN sebo.orders o ON o.id = rr.order_id

UNION ALL
SELECT
  ('refund:' || rf.id::text),
  'refund'::varchar(40),
  'refund_recorded'::varchar(80),
  'recorded'::varchar(40),
  'info'::varchar(20),
  rf.order_id,
  rf.id::text,
  rf.provider::varchar(80),
  'admin'::text,
  rf.amount_cents,
  rf.waehrung,
  ('Refund · ' || rf.provider)::text,
  (COALESCE(rf.reason, 'manual record') || COALESCE(' · ' || rf.provider_reference, ''))::text,
  rf.erstellt_am
FROM sebo.refund_records rf

UNION ALL
SELECT
  ('restock:' || rs.id::text),
  'restock'::varchar(40),
  'restock_recorded'::varchar(80),
  'recorded'::varchar(40),
  'info'::varchar(20),
  rs.order_id,
  rs.id::text,
  NULL::varchar(80),
  'admin'::text,
  NULL::integer,
  NULL::char(3),
  'Restock Record'::text,
  ('Qty ' || rs.total_quantity || COALESCE(' · ' || rs.reason, ''))::text,
  rs.erstellt_am
FROM sebo.restock_records rs

UNION ALL
SELECT
  ('exchange:' || ex.id::text),
  'exchange'::varchar(40),
  'exchange_' || ex.status,
  ex.status::varchar(40),
  CASE WHEN ex.status IN ('rejected','cancelled') THEN 'warn' ELSE 'info' END::varchar(20),
  ex.order_id,
  ex.id::text,
  NULL::varchar(80),
  'admin'::text,
  NULL::integer,
  NULL::char(3),
  ('Exchange ' || ex.status)::text,
  (COALESCE(ex.requested_replacement, 'replacement requested') || COALESCE(' · ' || ex.reason, ''))::text,
  ex.erstellt_am
FROM sebo.exchange_requests ex

UNION ALL
SELECT
  ('claim:' || cl.id::text),
  'claim'::varchar(40),
  ('claim_' || cl.claim_type)::varchar(80),
  cl.status::varchar(40),
  CASE WHEN cl.status IN ('rejected','cancelled') THEN 'warn' ELSE 'info' END::varchar(20),
  cl.order_id,
  cl.id::text,
  NULL::varchar(80),
  'admin'::text,
  cl.compensation_cents,
  o.waehrung,
  ('Claim ' || cl.claim_type || ' · ' || cl.status)::text,
  COALESCE(cl.description, cl.resolution),
  cl.erstellt_am
FROM sebo.claim_requests cl
LEFT JOIN sebo.orders o ON o.id = cl.order_id

UNION ALL
SELECT
  ('adjustment:' || oa.id::text),
  'promotion'::varchar(40),
  ('adjustment_' || oa.type)::varchar(80),
  'recorded'::varchar(40),
  'info'::varchar(20),
  oa.order_id,
  oa.id::text,
  oa.source::varchar(80),
  'system'::text,
  oa.amount_cents,
  oa.waehrung,
  ('Adjustment ' || oa.type || COALESCE(' · ' || oa.code, ''))::text,
  oa.description,
  oa.erstellt_am
FROM sebo.order_adjustments oa

UNION ALL
SELECT
  ('tax:' || otl.id::text),
  'tax'::varchar(40),
  'tax_line'::varchar(80),
  'recorded'::varchar(40),
  'info'::varchar(20),
  otl.order_id,
  otl.id::text,
  tr.handle::varchar(80),
  'system'::text,
  otl.amount_cents,
  otl.waehrung,
  ('Tax Line · ' || otl.title)::text,
  (otl.rate::text || '% · taxable ' || otl.taxable_cents::text)::text,
  otl.erstellt_am
FROM sebo.order_tax_lines otl
LEFT JOIN sebo.tax_regions tr ON tr.id = otl.tax_region_id

UNION ALL
SELECT
  ('audit:' || COALESCE(al.id::text, md5(al.action || COALESCE(al.resource_id,'') || al.erstellt_am::text))),
  'audit'::varchar(40),
  al.action::varchar(80),
  'recorded'::varchar(40),
  COALESCE(al.severity, 'info')::varchar(20),
  CASE WHEN al.resource_type = 'order' AND al.resource_id ~* '^[0-9a-f-]{36}$' THEN al.resource_id::uuid ELSE NULL END AS order_id,
  COALESCE(al.resource_id, al.entity)::text AS ref_id,
  NULL::varchar(80),
  COALESCE(al.actor_email, al.actor_type, 'admin')::text,
  NULL::integer,
  NULL::char(3),
  al.action::text,
  NULL::text,
  al.erstellt_am
FROM sebo.audit_log al
WHERE al.resource_type IN ('order','commerce','payment','fulfillment','coupon')
   OR al.action ILIKE ANY (ARRAY['%order%','%payment%','%fulfillment%','%coupon%','%shipping%','%tax%']);
