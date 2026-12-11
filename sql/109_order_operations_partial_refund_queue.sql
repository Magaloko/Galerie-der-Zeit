-- 109_order_operations_partial_refund_queue.sql
-- Keep partial refunds open in the Operations Cockpit without changing migration 097.

ALTER VIEW sebo.order_operations_cockpit RENAME TO order_operations_cockpit_v097;

CREATE VIEW sebo.order_operations_cockpit AS
SELECT *
FROM sebo.order_operations_cockpit_v097
WHERE queue <> 'refund'

UNION ALL

SELECT
  'refund-followup:' || rr.id::text AS operation_id,
  'refund'::varchar(40) AS queue,
  'warn'::varchar(20) AS severity,
  78::integer AS priority,
  'refund_missing'::varchar(80) AS operation_type,
  rr.status::varchar(40) AS status,
  rr.order_id,
  o.order_number,
  o.customer_email,
  o.customer_name,
  GREATEST(rr.refund_cents - totals.completed_cents, 0)::integer AS amount_cents,
  o.waehrung,
  NULL::varchar(80) AS provider,
  sc.name AS sales_channel_name,
  so.name AS shipping_option_name,
  'Refund offen'::text AS title,
  ('Verbleibender Refund-Betrag: ' || GREATEST(rr.refund_cents - totals.completed_cents, 0)::text || ' Cent')::text AS detail,
  'Refund Record erfassen'::text AS primary_action,
  rr.erstellt_am AS created_at,
  rr.erstellt_am + interval '24 hours' AS due_at
FROM sebo.return_requests rr
JOIN sebo.orders o ON o.id = rr.order_id
LEFT JOIN sebo.sales_channels sc ON sc.id = o.sales_channel_id
LEFT JOIN sebo.shipping_options so ON so.id = o.shipping_option_id
LEFT JOIN LATERAL (
  SELECT
    COALESCE(SUM(rf.amount_cents) FILTER (WHERE rf.status IN ('succeeded','recorded')), 0)::integer AS completed_cents,
    COUNT(*) FILTER (WHERE rf.status = 'pending')::integer AS pending_count
  FROM sebo.refund_records rf
  WHERE rf.return_request_id = rr.id
) totals ON true
WHERE rr.status IN ('approved','received')
  AND rr.refund_cents > 0
  AND totals.pending_count = 0
  AND totals.completed_cents < rr.refund_cents;

COMMENT ON VIEW sebo.order_operations_cockpit IS
  'Operations queue with outstanding partial-refund amounts; based on migration 097.';
