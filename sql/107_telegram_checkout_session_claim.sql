-- ---------------------------------------------------------------------------
-- Migration 107: Telegram Checkout Session Claim + Payment Idempotency
-- ---------------------------------------------------------------------------
-- Successful-payment deliveries may arrive more than once or concurrently.
-- A session is claimed atomically before creating an order. Unique partial
-- indexes make provider charges and resulting order links globally idempotent.

ALTER TABLE sebo.telegram_checkout_sessions
  ADD COLUMN IF NOT EXISTS claim_token UUID;

ALTER TABLE sebo.telegram_checkout_sessions
  DROP CONSTRAINT IF EXISTS telegram_checkout_sessions_status_check;

ALTER TABLE sebo.telegram_checkout_sessions
  ADD CONSTRAINT telegram_checkout_sessions_status_check
  CHECK (status IN ('pending','processing','paid','expired','failed'));

CREATE UNIQUE INDEX IF NOT EXISTS uq_telegram_checkout_sessions_provider_charge
  ON sebo.telegram_checkout_sessions(provider_payment_charge_id)
  WHERE provider_payment_charge_id IS NOT NULL AND provider_payment_charge_id <> '';

CREATE UNIQUE INDEX IF NOT EXISTS uq_telegram_checkout_sessions_telegram_charge
  ON sebo.telegram_checkout_sessions(telegram_payment_charge_id)
  WHERE telegram_payment_charge_id IS NOT NULL AND telegram_payment_charge_id <> '';

CREATE UNIQUE INDEX IF NOT EXISTS uq_telegram_checkout_sessions_order
  ON sebo.telegram_checkout_sessions(order_id)
  WHERE order_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_payment_intent
  ON sebo.orders(stripe_payment_intent)
  WHERE stripe_payment_intent IS NOT NULL AND stripe_payment_intent <> '';
