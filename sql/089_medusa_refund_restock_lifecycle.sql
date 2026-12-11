-- ---------------------------------------------------------------------------
-- Migration 089: Medusa-style Refund / Restock Lifecycle
-- ---------------------------------------------------------------------------
-- Extends the Phase-4 return foundation with explicit received/refunded/restock
-- checkpoints and provider-neutral refund/restock audit records.

ALTER TABLE sebo.return_requests
  ADD COLUMN IF NOT EXISTS received_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS refunded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS restocked_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS sebo.refund_records (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id           UUID NOT NULL REFERENCES sebo.orders(id) ON DELETE CASCADE,
    return_request_id  UUID REFERENCES sebo.return_requests(id) ON DELETE SET NULL,
    status             VARCHAR(24) NOT NULL DEFAULT 'succeeded'
                       CHECK (status IN ('pending','succeeded','failed','cancelled')),
    provider           VARCHAR(80) NOT NULL DEFAULT 'manual',
    amount_cents       INTEGER NOT NULL CHECK (amount_cents >= 0),
    waehrung           VARCHAR(3) NOT NULL DEFAULT 'USD',
    provider_reference TEXT,
    reason             TEXT,
    metadata           JSONB NOT NULL DEFAULT '{}',
    erstellt_von       UUID,
    erstellt_am        TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_refund_records_order
  ON sebo.refund_records(order_id, status);
CREATE INDEX IF NOT EXISTS idx_refund_records_return
  ON sebo.refund_records(return_request_id);

CREATE TABLE IF NOT EXISTS sebo.restock_records (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id           UUID NOT NULL REFERENCES sebo.orders(id) ON DELETE CASCADE,
    return_request_id  UUID REFERENCES sebo.return_requests(id) ON DELETE SET NULL,
    status             VARCHAR(24) NOT NULL DEFAULT 'completed'
                       CHECK (status IN ('pending','completed','failed','cancelled')),
    location_id        UUID REFERENCES sebo.stock_locations(id) ON DELETE SET NULL,
    total_quantity     INTEGER NOT NULL DEFAULT 0 CHECK (total_quantity >= 0),
    reason             TEXT,
    metadata           JSONB NOT NULL DEFAULT '{}',
    erstellt_von       UUID,
    erstellt_am        TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_restock_records_order
  ON sebo.restock_records(order_id, status);
CREATE INDEX IF NOT EXISTS idx_restock_records_return
  ON sebo.restock_records(return_request_id);
