ALTER TABLE sebo.orders
  ADD COLUMN IF NOT EXISTS admin_archived_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS admin_archived_by UUID REFERENCES sebo.benutzer(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_orders_admin_active_created
  ON sebo.orders(erstellt_am DESC) WHERE admin_archived_at IS NULL;
