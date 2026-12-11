-- Order-linked purchase/redeem entries remain idempotent. Manual adjustments
-- have no order and must permit more than one entry per customer/reason.
ALTER TABLE sebo.loyalty_points_history
  DROP CONSTRAINT IF EXISTS loyalty_history_purchase_once;
CREATE UNIQUE INDEX IF NOT EXISTS loyalty_history_order_once
  ON sebo.loyalty_points_history(customer_id, order_id, reason)
  WHERE order_id IS NOT NULL AND reason IN ('purchase', 'redeem');
