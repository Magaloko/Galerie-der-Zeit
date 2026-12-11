-- ---------------------------------------------------------------------------
-- Migration 106: Fix variant price-list updated timestamp
-- ---------------------------------------------------------------------------
-- The runtime layer orders and updates product_variant_price_list_prices by
-- aktualisiert_am. Migration 086 created the table with erstellt_am only.
-- Add the missing column idempotently for deployed Commerce Layer pages.

ALTER TABLE sebo.product_variant_price_list_prices
  ADD COLUMN IF NOT EXISTS aktualisiert_am TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE sebo.product_variant_price_list_prices
SET aktualisiert_am = COALESCE(aktualisiert_am, erstellt_am, now());

CREATE INDEX IF NOT EXISTS idx_variant_price_list_prices_updated
  ON sebo.product_variant_price_list_prices(aktualisiert_am DESC);
