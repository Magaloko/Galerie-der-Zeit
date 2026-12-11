-- ---------------------------------------------------------------------------
-- Migration 087: Medusa-style Telegram Commerce Checkout Sessions
-- ---------------------------------------------------------------------------
-- Telegram invoice_payload is limited to 128 bytes. Store the full server-side
-- commerce checkout snapshot in DB and send only {"sid":"uuid"} to Telegram.

CREATE TABLE IF NOT EXISTS sebo.telegram_checkout_sessions (
    id                           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id                  UUID        NOT NULL REFERENCES sebo.customers(id) ON DELETE CASCADE,
    telegram_chat_id             BIGINT      NOT NULL,
    status                       TEXT        NOT NULL DEFAULT 'pending'
      CHECK (status IN ('pending','paid','expired','failed')),
    currency                     VARCHAR(3)  NOT NULL DEFAULT 'USD',
    subtotal_cents               INTEGER     NOT NULL DEFAULT 0,
    rabatt_cents                 INTEGER     NOT NULL DEFAULT 0,
    versand_cents                INTEGER     NOT NULL DEFAULT 0,
    tax_total_cents              INTEGER     NOT NULL DEFAULT 0,
    total_cents                  INTEGER     NOT NULL DEFAULT 0,
    sales_channel_id             UUID        REFERENCES sebo.sales_channels(id) ON DELETE SET NULL,
    shipping_option_id           UUID        REFERENCES sebo.shipping_options(id) ON DELETE SET NULL,
    price_list_id                UUID        REFERENCES sebo.price_lists(id) ON DELETE SET NULL,
    items                        JSONB       NOT NULL DEFAULT '[]',
    order_input                  JSONB       NOT NULL DEFAULT '{}',
    commerce_context             JSONB       NOT NULL DEFAULT '{}',
    telegram_payment_charge_id   TEXT,
    provider_payment_charge_id   TEXT,
    order_id                     UUID        REFERENCES sebo.orders(id) ON DELETE SET NULL,
    expires_at                   TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '30 minutes'),
    erstellt_am                  TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am              TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_telegram_checkout_sessions_customer
  ON sebo.telegram_checkout_sessions(customer_id, erstellt_am DESC);

CREATE INDEX IF NOT EXISTS idx_telegram_checkout_sessions_pending
  ON sebo.telegram_checkout_sessions(status, expires_at)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_telegram_checkout_sessions_payment_charge
  ON sebo.telegram_checkout_sessions(provider_payment_charge_id)
  WHERE provider_payment_charge_id IS NOT NULL;
