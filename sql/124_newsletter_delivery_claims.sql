-- Existing rows represent successfully recorded sends. New sends acquire a
-- durable pending claim before contacting a provider; crashed claims remain
-- pending for operator reconciliation instead of silently sending twice.
ALTER TABLE sebo.newsletter_sends
  ADD COLUMN IF NOT EXISTS delivery_status text NOT NULL DEFAULT 'sent'
    CHECK (delivery_status IN ('pending','sent','failed'));
