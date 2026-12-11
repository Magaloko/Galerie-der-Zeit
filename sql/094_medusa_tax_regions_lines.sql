-- ---------------------------------------------------------------------------
-- Migration 094: Medusa-style Tax Regions / Tax Lines
-- ---------------------------------------------------------------------------
-- Adds tax-region and tax-line records while keeping legacy order/order_item
-- tax columns as the compatibility layer.

CREATE TABLE IF NOT EXISTS sebo.tax_regions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(160) NOT NULL,
    handle          VARCHAR(80) NOT NULL UNIQUE,
    country_code    CHAR(2),
    region_code     VARCHAR(32),
    default_rate    NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (default_rate >= 0),
    waehrung        CHAR(3) NOT NULL DEFAULT 'USD',
    aktiv           BOOLEAN NOT NULL DEFAULT true,
    is_default      BOOLEAN NOT NULL DEFAULT false,
    metadata        JSONB NOT NULL DEFAULT '{}',
    erstellt_am     TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_tax_regions_one_default
  ON sebo.tax_regions(is_default)
  WHERE is_default = true;
CREATE INDEX IF NOT EXISTS idx_tax_regions_country
  ON sebo.tax_regions(country_code, aktiv);

INSERT INTO sebo.tax_regions (name, handle, country_code, default_rate, waehrung, is_default, metadata)
VALUES ('Kazakhstan VAT', 'kz-vat', 'KZ', 12.00, 'KZT', true, '{"source":"migration_094"}'::jsonb)
ON CONFLICT (handle) DO NOTHING;

CREATE TABLE IF NOT EXISTS sebo.order_tax_lines (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id        UUID NOT NULL REFERENCES sebo.orders(id) ON DELETE CASCADE,
    tax_region_id   UUID REFERENCES sebo.tax_regions(id) ON DELETE SET NULL,
    title           VARCHAR(160) NOT NULL,
    code            VARCHAR(80),
    rate            NUMERIC(5,2) NOT NULL DEFAULT 0,
    amount_cents    INTEGER NOT NULL DEFAULT 0 CHECK (amount_cents >= 0),
    taxable_cents   INTEGER NOT NULL DEFAULT 0 CHECK (taxable_cents >= 0),
    waehrung        CHAR(3) NOT NULL DEFAULT 'USD',
    source          VARCHAR(50) NOT NULL DEFAULT 'checkout',
    source_key      VARCHAR(180) NOT NULL,
    metadata        JSONB NOT NULL DEFAULT '{}',
    erstellt_am     TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(order_id, source_key)
);

CREATE TABLE IF NOT EXISTS sebo.order_item_tax_lines (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id        UUID NOT NULL REFERENCES sebo.orders(id) ON DELETE CASCADE,
    order_item_id   UUID NOT NULL REFERENCES sebo.order_items(id) ON DELETE CASCADE,
    order_tax_line_id UUID REFERENCES sebo.order_tax_lines(id) ON DELETE SET NULL,
    tax_region_id   UUID REFERENCES sebo.tax_regions(id) ON DELETE SET NULL,
    title           VARCHAR(160) NOT NULL,
    code            VARCHAR(80),
    rate            NUMERIC(5,2) NOT NULL DEFAULT 0,
    amount_cents    INTEGER NOT NULL DEFAULT 0 CHECK (amount_cents >= 0),
    taxable_cents   INTEGER NOT NULL DEFAULT 0 CHECK (taxable_cents >= 0),
    waehrung        CHAR(3) NOT NULL DEFAULT 'USD',
    source          VARCHAR(50) NOT NULL DEFAULT 'checkout',
    source_key      VARCHAR(180) NOT NULL,
    metadata        JSONB NOT NULL DEFAULT '{}',
    erstellt_am     TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(order_item_id, source_key)
);

CREATE INDEX IF NOT EXISTS idx_order_tax_lines_order
  ON sebo.order_tax_lines(order_id, erstellt_am DESC);
CREATE INDEX IF NOT EXISTS idx_order_item_tax_lines_order
  ON sebo.order_item_tax_lines(order_id, erstellt_am DESC);
CREATE INDEX IF NOT EXISTS idx_order_item_tax_lines_item
  ON sebo.order_item_tax_lines(order_item_id);
