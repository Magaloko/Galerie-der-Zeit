-- ---------------------------------------------------------------------------
-- Migration 088: Medusa-style Fulfillment / Returns Foundation
-- ---------------------------------------------------------------------------
-- Additive lifecycle tables for post-order operations. No existing order flow is
-- changed by this migration alone.

CREATE TABLE IF NOT EXISTS sebo.fulfillments (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id          UUID NOT NULL REFERENCES sebo.orders(id) ON DELETE CASCADE,
    status            VARCHAR(24) NOT NULL DEFAULT 'fulfilled'
                      CHECK (status IN ('pending','fulfilled','shipped','cancelled')),
    provider          VARCHAR(80) NOT NULL DEFAULT 'manual',
    tracking_nummer   TEXT,
    tracking_url      TEXT,
    shipped_at        TIMESTAMPTZ,
    fulfilled_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    metadata          JSONB NOT NULL DEFAULT '{}',
    erstellt_von      UUID,
    erstellt_am       TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fulfillments_order
  ON sebo.fulfillments(order_id, status);

CREATE TABLE IF NOT EXISTS sebo.fulfillment_items (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fulfillment_id     UUID NOT NULL REFERENCES sebo.fulfillments(id) ON DELETE CASCADE,
    order_item_id      UUID REFERENCES sebo.order_items(id) ON DELETE SET NULL,
    inventory_reservation_id UUID REFERENCES sebo.inventory_reservations(id) ON DELETE SET NULL,
    produkt_id         UUID REFERENCES sebo.produkte(id) ON DELETE SET NULL,
    variant_id         UUID REFERENCES sebo.product_variants(id) ON DELETE SET NULL,
    quantity           INTEGER NOT NULL CHECK (quantity > 0),
    metadata           JSONB NOT NULL DEFAULT '{}',
    erstellt_am        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fulfillment_items_fulfillment
  ON sebo.fulfillment_items(fulfillment_id);
CREATE INDEX IF NOT EXISTS idx_fulfillment_items_order_item
  ON sebo.fulfillment_items(order_item_id);

CREATE TABLE IF NOT EXISTS sebo.return_requests (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id        UUID NOT NULL REFERENCES sebo.orders(id) ON DELETE CASCADE,
    status          VARCHAR(24) NOT NULL DEFAULT 'requested'
                    CHECK (status IN ('requested','approved','received','refunded','rejected','cancelled')),
    reason          TEXT,
    refund_cents    INTEGER NOT NULL DEFAULT 0 CHECK (refund_cents >= 0),
    restock         BOOLEAN NOT NULL DEFAULT false,
    metadata        JSONB NOT NULL DEFAULT '{}',
    erstellt_von    UUID,
    erstellt_am     TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_return_requests_order
  ON sebo.return_requests(order_id, status);

CREATE TABLE IF NOT EXISTS sebo.return_request_items (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    return_request_id UUID NOT NULL REFERENCES sebo.return_requests(id) ON DELETE CASCADE,
    order_item_id     UUID REFERENCES sebo.order_items(id) ON DELETE SET NULL,
    produkt_id        UUID REFERENCES sebo.produkte(id) ON DELETE SET NULL,
    variant_id        UUID REFERENCES sebo.product_variants(id) ON DELETE SET NULL,
    quantity          INTEGER NOT NULL CHECK (quantity > 0),
    refund_cents      INTEGER NOT NULL DEFAULT 0 CHECK (refund_cents >= 0),
    metadata          JSONB NOT NULL DEFAULT '{}',
    erstellt_am       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_return_request_items_return
  ON sebo.return_request_items(return_request_id);

CREATE TABLE IF NOT EXISTS sebo.exchange_requests (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id        UUID NOT NULL REFERENCES sebo.orders(id) ON DELETE CASCADE,
    status          VARCHAR(24) NOT NULL DEFAULT 'requested'
                    CHECK (status IN ('requested','approved','shipped','completed','rejected','cancelled')),
    reason          TEXT,
    metadata        JSONB NOT NULL DEFAULT '{}',
    erstellt_von    UUID,
    erstellt_am     TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_exchange_requests_order
  ON sebo.exchange_requests(order_id, status);

CREATE TABLE IF NOT EXISTS sebo.claim_requests (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id        UUID NOT NULL REFERENCES sebo.orders(id) ON DELETE CASCADE,
    status          VARCHAR(24) NOT NULL DEFAULT 'open'
                    CHECK (status IN ('open','reviewing','accepted','rejected','closed')),
    claim_type      VARCHAR(40) NOT NULL DEFAULT 'other',
    description     TEXT,
    metadata        JSONB NOT NULL DEFAULT '{}',
    erstellt_von    UUID,
    erstellt_am     TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_claim_requests_order
  ON sebo.claim_requests(order_id, status);
