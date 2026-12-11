-- 073_loyalty_pending.sql
-- Speichert im Checkout angegebene Loyalty-Punkte vor der Bezahlung.
-- Punkte werden erst bei status='paid' tatsächlich vom Konto abgezogen.

ALTER TABLE sebo.orders
  ADD COLUMN IF NOT EXISTS pending_loyalty_points INTEGER NOT NULL DEFAULT 0;

COMMENT ON COLUMN sebo.orders.pending_loyalty_points IS
  'Im Checkout gewünschte Loyalty-Punkte; werden bei status=paid eingelöst';
