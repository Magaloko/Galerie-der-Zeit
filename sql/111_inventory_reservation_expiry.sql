-- ---------------------------------------------------------------------------
-- Migration 111: Inventory Reservation Expiry
-- ---------------------------------------------------------------------------
-- Adds an explicit lifecycle deadline to order inventory reservations. The
-- database default keeps every write path consistent; the worker is added in
-- application code and only expires provider-free, unpaid pending orders.

ALTER TABLE sebo.inventory_reservations
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

UPDATE sebo.inventory_reservations
   SET expires_at = erstellt_am + interval '30 minutes'
 WHERE expires_at IS NULL;

ALTER TABLE sebo.inventory_reservations
  ALTER COLUMN expires_at SET DEFAULT (now() + interval '30 minutes'),
  ALTER COLUMN expires_at SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_inventory_reservations_active_expiry
  ON sebo.inventory_reservations (expires_at, order_id)
  WHERE status = 'active';

COMMENT ON COLUMN sebo.inventory_reservations.expires_at IS
  'Zeitpunkt, ab dem eine aktive providerfreie Pending-Order-Reservation automatisch freigegeben werden darf.';
