-- ---------------------------------------------------------------------------
-- Migration 097: Medusa-style Order Operations Cockpit
-- ---------------------------------------------------------------------------
-- Read-only operational queue view over existing order/payment/fulfillment and
-- post-order lifecycle tables. No behavior changes.

CREATE OR REPLACE VIEW sebo.order_operations_cockpit AS
WITH latest_fulfillment AS (
  SELECT DISTINCT ON (f.order_id)
    f.order_id,
    f.status,
    f.provider,
    f.tracking_nummer,
    f.tracking_url,
    f.erstellt_am,
    f.shipped_at,
    f.fulfilled_at
  FROM sebo.fulfillments f
  ORDER BY f.order_id, f.erstellt_am DESC
),
order_base AS (
  SELECT
    o.id AS order_id,
    o.order_number,
    o.customer_email,
    o.customer_name,
    o.status AS order_status,
    COALESCE(o.payment_status, 'unpaid') AS payment_status,
    o.payment_method,
    o.total_cents,
    o.waehrung,
    o.erstellt_am,
    o.bezahlt_am,
    o.versendet_am,
    o.tracking_nummer,
    o.tracking_url,
    sc.name AS sales_channel_name,
    sc.handle AS sales_channel_handle,
    so.name AS shipping_option_name,
    so.handle AS shipping_option_handle,
    so.requires_tracking,
    lf.status AS fulfillment_status,
    lf.provider AS fulfillment_provider,
    lf.tracking_nummer AS fulfillment_tracking_nummer,
    lf.tracking_url AS fulfillment_tracking_url,
    lf.erstellt_am AS fulfillment_created_at
  FROM sebo.orders o
  LEFT JOIN sebo.sales_channels sc ON sc.id = o.sales_channel_id
  LEFT JOIN sebo.shipping_options so ON so.id = o.shipping_option_id
  LEFT JOIN latest_fulfillment lf ON lf.order_id = o.id
)
SELECT
  ('payment-pending:' || ob.order_id::text) AS operation_id,
  'payment'::varchar(40) AS queue,
  CASE
    WHEN ob.payment_status = 'failed' OR ob.erstellt_am < now() - interval '48 hours' THEN 'critical'
    WHEN ob.erstellt_am < now() - interval '24 hours' THEN 'warn'
    ELSE 'info'
  END::varchar(20) AS severity,
  CASE
    WHEN ob.payment_status = 'failed' THEN 95
    WHEN ob.erstellt_am < now() - interval '48 hours' THEN 85
    WHEN ob.erstellt_am < now() - interval '24 hours' THEN 65
    ELSE 40
  END::integer AS priority,
  'payment_pending'::varchar(80) AS operation_type,
  ob.payment_status::varchar(40) AS status,
  ob.order_id,
  ob.order_number,
  ob.customer_email,
  ob.customer_name,
  ob.total_cents AS amount_cents,
  ob.waehrung,
  ob.payment_method::varchar(80) AS provider,
  ob.sales_channel_name,
  ob.shipping_option_name,
  'Payment offen'::text AS title,
  ('Order wartet auf Zahlung · ' || ob.payment_status || COALESCE(' · ' || ob.payment_method, ''))::text AS detail,
  'Payment prüfen / manuell markieren'::text AS primary_action,
  ob.erstellt_am AS created_at,
  ob.erstellt_am + interval '24 hours' AS due_at
FROM order_base ob
WHERE ob.order_status = 'pending'
  AND ob.payment_status NOT IN ('paid','refunded')

UNION ALL
SELECT
  ('fulfillment-due:' || ob.order_id::text),
  'fulfillment'::varchar(40),
  CASE
    WHEN COALESCE(ob.bezahlt_am, ob.erstellt_am) < now() - interval '72 hours' THEN 'critical'
    WHEN COALESCE(ob.bezahlt_am, ob.erstellt_am) < now() - interval '24 hours' THEN 'warn'
    ELSE 'info'
  END::varchar(20),
  CASE
    WHEN COALESCE(ob.bezahlt_am, ob.erstellt_am) < now() - interval '72 hours' THEN 90
    WHEN COALESCE(ob.bezahlt_am, ob.erstellt_am) < now() - interval '24 hours' THEN 70
    ELSE 45
  END::integer,
  'fulfillment_due'::varchar(80),
  COALESCE(ob.fulfillment_status, 'not_fulfilled')::varchar(40),
  ob.order_id,
  ob.order_number,
  ob.customer_email,
  ob.customer_name,
  ob.total_cents,
  ob.waehrung,
  COALESCE(ob.fulfillment_provider, 'manual')::varchar(80),
  ob.sales_channel_name,
  ob.shipping_option_name,
  'Fulfillment ausstehend'::text,
  ('Paid Order ohne shipped/fulfilled Fulfillment' || COALESCE(' · ' || ob.shipping_option_name, ''))::text,
  'Fulfillment erstellen / Tracking hinterlegen'::text,
  COALESCE(ob.bezahlt_am, ob.erstellt_am),
  COALESCE(ob.bezahlt_am, ob.erstellt_am) + interval '24 hours'
FROM order_base ob
WHERE ob.order_status = 'paid'
  AND ob.payment_status IN ('paid','partial')
  AND ob.versendet_am IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM sebo.fulfillments f
    WHERE f.order_id = ob.order_id AND f.status IN ('fulfilled','shipped')
  )

UNION ALL
SELECT
  ('tracking-missing:' || ob.order_id::text),
  'tracking'::varchar(40),
  CASE WHEN COALESCE(ob.versendet_am, ob.fulfillment_created_at, ob.erstellt_am) < now() - interval '24 hours' THEN 'warn' ELSE 'info' END::varchar(20),
  CASE WHEN COALESCE(ob.versendet_am, ob.fulfillment_created_at, ob.erstellt_am) < now() - interval '24 hours' THEN 60 ELSE 35 END::integer,
  'tracking_missing'::varchar(80),
  COALESCE(ob.fulfillment_status, ob.order_status)::varchar(40),
  ob.order_id,
  ob.order_number,
  ob.customer_email,
  ob.customer_name,
  ob.total_cents,
  ob.waehrung,
  COALESCE(ob.fulfillment_provider, 'manual')::varchar(80),
  ob.sales_channel_name,
  ob.shipping_option_name,
  'Tracking fehlt'::text,
  'Shipping Option verlangt Tracking, aber keine Tracking-Nummer ist hinterlegt'::text,
  'Tracking ergänzen'::text,
  COALESCE(ob.versendet_am, ob.fulfillment_created_at, ob.erstellt_am),
  COALESCE(ob.versendet_am, ob.fulfillment_created_at, ob.erstellt_am) + interval '12 hours'
FROM order_base ob
WHERE COALESCE(ob.requires_tracking, false) = true
  AND (ob.order_status IN ('fulfilled','completed') OR ob.fulfillment_status IN ('fulfilled','shipped'))
  AND COALESCE(ob.tracking_nummer, ob.fulfillment_tracking_nummer, '') = ''

UNION ALL
SELECT
  ('webhook-attention:' || we.provider || ':' || we.event_id),
  'webhook'::varchar(40),
  CASE WHEN we.processed_am < now() - interval '30 minutes' THEN 'critical' ELSE 'warn' END::varchar(20),
  CASE WHEN we.processed_am < now() - interval '30 minutes' THEN 98 ELSE 80 END::integer,
  COALESCE(we.event_type, 'webhook')::varchar(80),
  we.status::varchar(40),
  we.order_id,
  o.order_number,
  o.customer_email,
  o.customer_name,
  o.total_cents,
  o.waehrung,
  we.provider::varchar(80),
  sc.name,
  so.name,
  'Webhook prüfen'::text,
  (we.provider || ' · ' || COALESCE(we.event_type, 'webhook') || ' · ' || we.event_id)::text,
  'Webhook-Status prüfen / Retry analysieren'::text,
  we.processed_am,
  we.processed_am + interval '15 minutes'
FROM sebo.webhook_events we
LEFT JOIN sebo.orders o ON o.id = we.order_id
LEFT JOIN sebo.sales_channels sc ON sc.id = o.sales_channel_id
LEFT JOIN sebo.shipping_options so ON so.id = o.shipping_option_id
WHERE we.status <> 'processed'

UNION ALL
SELECT
  ('payment-failed:' || ppr.id::text),
  'payment'::varchar(40),
  'critical'::varchar(20),
  100::integer,
  ppr.event_type::varchar(80),
  ppr.status::varchar(40),
  ppr.order_id,
  o.order_number,
  o.customer_email,
  o.customer_name,
  ppr.amount_cents,
  ppr.waehrung,
  ppr.provider::varchar(80),
  sc.name,
  so.name,
  'Payment Provider Fehler'::text,
  (ppr.provider || ' · ' || ppr.direction || COALESCE(' · ' || ppr.provider_reference, ''))::text,
  'Provider Record prüfen / Kunden kontaktieren'::text,
  ppr.erstellt_am,
  ppr.erstellt_am + interval '1 hour'
FROM sebo.payment_provider_records ppr
JOIN sebo.orders o ON o.id = ppr.order_id
LEFT JOIN sebo.sales_channels sc ON sc.id = o.sales_channel_id
LEFT JOIN sebo.shipping_options so ON so.id = o.shipping_option_id
WHERE ppr.status IN ('failed','cancelled')
  AND ppr.erstellt_am >= now() - interval '30 days'

UNION ALL
SELECT
  ('return-open:' || rr.id::text),
  'return'::varchar(40),
  CASE WHEN rr.erstellt_am < now() - interval '72 hours' THEN 'warn' ELSE 'info' END::varchar(20),
  CASE WHEN rr.erstellt_am < now() - interval '72 hours' THEN 75 ELSE 50 END::integer,
  'return_request'::varchar(80),
  rr.status::varchar(40),
  rr.order_id,
  o.order_number,
  o.customer_email,
  o.customer_name,
  rr.refund_cents,
  o.waehrung,
  NULL::varchar(80),
  sc.name,
  so.name,
  'Return offen'::text,
  COALESCE(rr.reason, 'Return Request bearbeiten')::text,
  'Return prüfen / Status aktualisieren'::text,
  rr.erstellt_am,
  rr.erstellt_am + interval '72 hours'
FROM sebo.return_requests rr
JOIN sebo.orders o ON o.id = rr.order_id
LEFT JOIN sebo.sales_channels sc ON sc.id = o.sales_channel_id
LEFT JOIN sebo.shipping_options so ON so.id = o.shipping_option_id
WHERE rr.status NOT IN ('refunded','rejected','cancelled')

UNION ALL
SELECT
  ('refund-followup:' || rr.id::text),
  'refund'::varchar(40),
  'warn'::varchar(20),
  78::integer,
  'refund_missing'::varchar(80),
  rr.status::varchar(40),
  rr.order_id,
  o.order_number,
  o.customer_email,
  o.customer_name,
  rr.refund_cents,
  o.waehrung,
  NULL::varchar(80),
  sc.name,
  so.name,
  'Refund fehlt'::text,
  'Return ist approved/received, aber kein Refund Record ist vorhanden'::text,
  'Refund Record erfassen'::text,
  rr.erstellt_am,
  rr.erstellt_am + interval '24 hours'
FROM sebo.return_requests rr
JOIN sebo.orders o ON o.id = rr.order_id
LEFT JOIN sebo.sales_channels sc ON sc.id = o.sales_channel_id
LEFT JOIN sebo.shipping_options so ON so.id = o.shipping_option_id
WHERE rr.status IN ('approved','received')
  AND rr.refund_cents > 0
  AND NOT EXISTS (SELECT 1 FROM sebo.refund_records rf WHERE rf.return_request_id = rr.id AND rf.status IN ('pending','succeeded','recorded'))

UNION ALL
SELECT
  ('restock-followup:' || rr.id::text),
  'restock'::varchar(40),
  'warn'::varchar(20),
  72::integer,
  'restock_missing'::varchar(80),
  rr.status::varchar(40),
  rr.order_id,
  o.order_number,
  o.customer_email,
  o.customer_name,
  rr.refund_cents,
  o.waehrung,
  NULL::varchar(80),
  sc.name,
  so.name,
  'Restock fehlt'::text,
  'Return ist für Restock markiert, aber kein Restock Record ist vorhanden'::text,
  'Restock erfassen'::text,
  rr.erstellt_am,
  rr.erstellt_am + interval '24 hours'
FROM sebo.return_requests rr
JOIN sebo.orders o ON o.id = rr.order_id
LEFT JOIN sebo.sales_channels sc ON sc.id = o.sales_channel_id
LEFT JOIN sebo.shipping_options so ON so.id = o.shipping_option_id
WHERE rr.restock = true
  AND rr.status IN ('received','refunded')
  AND NOT EXISTS (SELECT 1 FROM sebo.restock_records rs WHERE rs.return_request_id = rr.id AND rs.status IN ('pending','completed'))

UNION ALL
SELECT
  ('exchange-open:' || ex.id::text),
  'exchange'::varchar(40),
  CASE WHEN ex.erstellt_am < now() - interval '72 hours' THEN 'warn' ELSE 'info' END::varchar(20),
  CASE WHEN ex.erstellt_am < now() - interval '72 hours' THEN 70 ELSE 45 END::integer,
  'exchange_request'::varchar(80),
  ex.status::varchar(40),
  ex.order_id,
  o.order_number,
  o.customer_email,
  o.customer_name,
  o.total_cents,
  o.waehrung,
  NULL::varchar(80),
  sc.name,
  so.name,
  'Exchange offen'::text,
  COALESCE(ex.requested_replacement, ex.reason, 'Exchange Request bearbeiten')::text,
  'Exchange prüfen / Replacement verfolgen'::text,
  ex.erstellt_am,
  ex.erstellt_am + interval '72 hours'
FROM sebo.exchange_requests ex
JOIN sebo.orders o ON o.id = ex.order_id
LEFT JOIN sebo.sales_channels sc ON sc.id = o.sales_channel_id
LEFT JOIN sebo.shipping_options so ON so.id = o.shipping_option_id
WHERE ex.status NOT IN ('completed','rejected','cancelled')

UNION ALL
SELECT
  ('claim-open:' || cl.id::text),
  'claim'::varchar(40),
  CASE WHEN cl.erstellt_am < now() - interval '72 hours' THEN 'warn' ELSE 'info' END::varchar(20),
  CASE WHEN cl.erstellt_am < now() - interval '72 hours' THEN 70 ELSE 45 END::integer,
  ('claim_' || cl.claim_type)::varchar(80),
  cl.status::varchar(40),
  cl.order_id,
  o.order_number,
  o.customer_email,
  o.customer_name,
  cl.compensation_cents,
  o.waehrung,
  NULL::varchar(80),
  sc.name,
  so.name,
  'Claim offen'::text,
  COALESCE(cl.description, cl.resolution, 'Claim bearbeiten')::text,
  'Claim prüfen / schließen'::text,
  cl.erstellt_am,
  cl.erstellt_am + interval '72 hours'
FROM sebo.claim_requests cl
JOIN sebo.orders o ON o.id = cl.order_id
LEFT JOIN sebo.sales_channels sc ON sc.id = o.sales_channel_id
LEFT JOIN sebo.shipping_options so ON so.id = o.shipping_option_id
WHERE cl.status NOT IN ('rejected','closed');
