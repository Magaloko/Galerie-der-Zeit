-- ---------------------------------------------------------------------------
-- Migration 086: Medusa-style Variant Checkout
-- ---------------------------------------------------------------------------
-- Makes product variants available to cart/order/draft checkout flows while
-- keeping product-only legacy lines valid during the transition.

ALTER TABLE sebo.order_items
  ADD COLUMN IF NOT EXISTS variant_id UUID REFERENCES sebo.product_variants(id) ON DELETE SET NULL;

ALTER TABLE sebo.draft_order_items
  ADD COLUMN IF NOT EXISTS variant_id UUID REFERENCES sebo.product_variants(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_order_items_variant
  ON sebo.order_items(variant_id)
  WHERE variant_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_draft_order_items_variant
  ON sebo.draft_order_items(variant_id)
  WHERE variant_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_inventory_reservations_variant
  ON sebo.inventory_reservations(variant_id, status)
  WHERE variant_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS sebo.product_variant_price_list_prices (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    price_list_id   UUID        NOT NULL REFERENCES sebo.price_lists(id) ON DELETE CASCADE,
    variant_id      UUID        NOT NULL REFERENCES sebo.product_variants(id) ON DELETE CASCADE,
    amount_cents    INTEGER     NOT NULL CHECK (amount_cents >= 0),
    min_quantity    INTEGER,
    max_quantity    INTEGER,
    metadata        JSONB       NOT NULL DEFAULT '{}',
    erstellt_am     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_variant_price_list_prices_unique
  ON sebo.product_variant_price_list_prices(price_list_id, variant_id, COALESCE(min_quantity, -1), COALESCE(max_quantity, -1));

CREATE INDEX IF NOT EXISTS idx_variant_price_list_prices_variant
  ON sebo.product_variant_price_list_prices(variant_id);
