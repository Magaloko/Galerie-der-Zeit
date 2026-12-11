-- ---------------------------------------------------------------------------
-- Migration 092: Medusa-style Payment Provider Records
-- ---------------------------------------------------------------------------
-- Provider-neutral append-only-ish payment events. Keeps legacy order payment
-- columns intact and adds an audit-friendly abstraction layer.

CREATE TABLE IF NOT EXISTS sebo.payment_provider_records (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id            UUID NOT NULL REFERENCES sebo.orders(id) ON DELETE CASCADE,
    refund_record_id    UUID REFERENCES sebo.refund_records(id) ON DELETE SET NULL,
    provider            VARCHAR(80) NOT NULL DEFAULT 'manual',
    payment_method      VARCHAR(80),
    event_type          VARCHAR(60) NOT NULL,
    direction           VARCHAR(16) NOT NULL DEFAULT 'charge'
                        CHECK (direction IN ('charge','refund','adjustment')),
    status              VARCHAR(32) NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('unpaid','pending','partial','paid','succeeded','failed','refunded','cancelled','recorded')),
    amount_cents        INTEGER NOT NULL DEFAULT 0 CHECK (amount_cents >= 0),
    waehrung            CHAR(3) NOT NULL DEFAULT 'USD',
    provider_reference  TEXT,
    idempotency_key     VARCHAR(180) NOT NULL,
    metadata            JSONB NOT NULL DEFAULT '{}',
    erstellt_von        UUID,
    erstellt_am         TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am     TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(order_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_payment_provider_records_order
  ON sebo.payment_provider_records(order_id, erstellt_am DESC);
CREATE INDEX IF NOT EXISTS idx_payment_provider_records_refund
  ON sebo.payment_provider_records(refund_record_id);
CREATE INDEX IF NOT EXISTS idx_payment_provider_records_provider
  ON sebo.payment_provider_records(provider, status, erstellt_am DESC);
CREATE INDEX IF NOT EXISTS idx_payment_provider_records_reference
  ON sebo.payment_provider_records(provider_reference);
