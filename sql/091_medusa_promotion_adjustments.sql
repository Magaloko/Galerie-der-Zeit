-- ---------------------------------------------------------------------------
-- Migration 091: Medusa-style Promotion / Adjustment Lines
-- ---------------------------------------------------------------------------
-- Adds audit-friendly adjustment records while keeping legacy coupon/order
-- discount columns intact.

CREATE TABLE IF NOT EXISTS sebo.order_adjustments (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id        UUID NOT NULL REFERENCES sebo.orders(id) ON DELETE CASCADE,
    coupon_id       UUID REFERENCES sebo.coupons(id) ON DELETE SET NULL,
    campaign_id     UUID REFERENCES sebo.promotion_campaigns(id) ON DELETE SET NULL,
    type            VARCHAR(40) NOT NULL DEFAULT 'promotion'
                    CHECK (type IN ('promotion','manual','shipping','tax','loyalty','other')),
    code            VARCHAR(80),
    description     TEXT,
    amount_cents    INTEGER NOT NULL CHECK (amount_cents >= 0),
    waehrung        CHAR(3) NOT NULL DEFAULT 'USD',
    source          VARCHAR(80) NOT NULL DEFAULT 'checkout',
    source_key      VARCHAR(160) NOT NULL,
    metadata        JSONB NOT NULL DEFAULT '{}',
    erstellt_am     TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(order_id, source_key)
);

CREATE INDEX IF NOT EXISTS idx_order_adjustments_order
  ON sebo.order_adjustments(order_id, erstellt_am DESC);
CREATE INDEX IF NOT EXISTS idx_order_adjustments_coupon
  ON sebo.order_adjustments(coupon_id);
CREATE INDEX IF NOT EXISTS idx_order_adjustments_campaign
  ON sebo.order_adjustments(campaign_id);

CREATE TABLE IF NOT EXISTS sebo.order_item_adjustments (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id            UUID NOT NULL REFERENCES sebo.orders(id) ON DELETE CASCADE,
    order_item_id       UUID NOT NULL REFERENCES sebo.order_items(id) ON DELETE CASCADE,
    order_adjustment_id UUID REFERENCES sebo.order_adjustments(id) ON DELETE SET NULL,
    type                VARCHAR(40) NOT NULL DEFAULT 'promotion'
                        CHECK (type IN ('promotion','manual','item_discount','loyalty','other')),
    code                VARCHAR(80),
    description         TEXT,
    amount_cents        INTEGER NOT NULL CHECK (amount_cents >= 0),
    waehrung            CHAR(3) NOT NULL DEFAULT 'USD',
    source              VARCHAR(80) NOT NULL DEFAULT 'checkout',
    source_key          VARCHAR(180) NOT NULL,
    metadata            JSONB NOT NULL DEFAULT '{}',
    erstellt_am         TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am     TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(order_item_id, source_key)
);

CREATE INDEX IF NOT EXISTS idx_order_item_adjustments_order
  ON sebo.order_item_adjustments(order_id, erstellt_am DESC);
CREATE INDEX IF NOT EXISTS idx_order_item_adjustments_item
  ON sebo.order_item_adjustments(order_item_id);
CREATE INDEX IF NOT EXISTS idx_order_item_adjustments_parent
  ON sebo.order_item_adjustments(order_adjustment_id);
