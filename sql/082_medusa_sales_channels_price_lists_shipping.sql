-- ---------------------------------------------------------------------------
-- Migration 082: Medusa-style Sales Channels, Price Lists, Shipping Options
-- ---------------------------------------------------------------------------
-- Adds the next Medusa commerce layer without replacing existing checkout logic.
-- The tables are intentionally additive and optional: existing orders/products
-- continue to work, while admin can model channels, regional price lists and
-- shipping methods like in Medusa.

CREATE TABLE IF NOT EXISTS sebo.sales_channels (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(160) NOT NULL,
    handle          VARCHAR(80)  UNIQUE NOT NULL,
    beschreibung    TEXT,
    aktiv           BOOLEAN      NOT NULL DEFAULT true,
    is_default      BOOLEAN      NOT NULL DEFAULT false,
    metadata        JSONB        NOT NULL DEFAULT '{}',
    erstellt_am     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    aktualisiert_am TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_sales_channels_default
    ON sebo.sales_channels(is_default)
    WHERE is_default = true;

INSERT INTO sebo.sales_channels (name, handle, beschreibung, is_default, metadata)
VALUES
  ('Galerie Website', 'website', 'Default storefront channel', true, '{"source":"migration_082"}'::jsonb),
  ('Telegram Mini App', 'telegram', 'Telegram storefront / assisted sales', false, '{"source":"migration_082"}'::jsonb),
  ('Manual Admin Sales', 'admin', 'Manual orders and draft orders', false, '{"source":"migration_082"}'::jsonb)
ON CONFLICT (handle) DO NOTHING;

CREATE TABLE IF NOT EXISTS sebo.product_sales_channels (
    produkt_id      UUID NOT NULL REFERENCES sebo.produkte(id) ON DELETE CASCADE,
    sales_channel_id UUID NOT NULL REFERENCES sebo.sales_channels(id) ON DELETE CASCADE,
    PRIMARY KEY (produkt_id, sales_channel_id)
);

-- Existing active products are available on the website channel by default.
INSERT INTO sebo.product_sales_channels (produkt_id, sales_channel_id)
SELECT p.id, sc.id
FROM sebo.produkte p
JOIN sebo.sales_channels sc ON sc.handle = 'website'
WHERE p.aktiv = true
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS sebo.price_lists (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(160) NOT NULL,
    handle          VARCHAR(80)  UNIQUE NOT NULL,
    beschreibung    TEXT,
    typ             VARCHAR(20)  NOT NULL DEFAULT 'sale'
                    CHECK (typ IN ('sale','override','b2b','campaign')),
    waehrung        CHAR(3)      NOT NULL DEFAULT 'USD',
    starts_at       TIMESTAMPTZ,
    ends_at         TIMESTAMPTZ,
    aktiv           BOOLEAN      NOT NULL DEFAULT true,
    customer_group  VARCHAR(40),
    sales_channel_id UUID       REFERENCES sebo.sales_channels(id) ON DELETE SET NULL,
    metadata        JSONB        NOT NULL DEFAULT '{}',
    erstellt_am     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    aktualisiert_am TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_price_lists_active ON sebo.price_lists(aktiv, starts_at, ends_at);
CREATE INDEX IF NOT EXISTS idx_price_lists_channel ON sebo.price_lists(sales_channel_id);

CREATE TABLE IF NOT EXISTS sebo.product_price_list_prices (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    price_list_id   UUID        NOT NULL REFERENCES sebo.price_lists(id) ON DELETE CASCADE,
    produkt_id      UUID        NOT NULL REFERENCES sebo.produkte(id) ON DELETE CASCADE,
    amount_cents    INTEGER     NOT NULL CHECK (amount_cents >= 0),
    min_quantity    INTEGER,
    max_quantity    INTEGER,
    metadata        JSONB       NOT NULL DEFAULT '{}',
    erstellt_am     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_product_price_list_prices_unique
    ON sebo.product_price_list_prices(price_list_id, produkt_id, COALESCE(min_quantity, -1), COALESCE(max_quantity, -1));
CREATE INDEX IF NOT EXISTS idx_product_price_list_prices_product ON sebo.product_price_list_prices(produkt_id);

CREATE TABLE IF NOT EXISTS sebo.shipping_options (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(160) NOT NULL,
    handle          VARCHAR(80)  UNIQUE NOT NULL,
    beschreibung    TEXT,
    preis_cents     INTEGER     NOT NULL DEFAULT 0,
    waehrung        CHAR(3)     NOT NULL DEFAULT 'USD',
    land            CHAR(2),
    region          VARCHAR(80),
    provider        VARCHAR(80) NOT NULL DEFAULT 'manual',
    aktiv           BOOLEAN     NOT NULL DEFAULT true,
    min_total_cents INTEGER,
    max_total_cents INTEGER,
    sales_channel_id UUID      REFERENCES sebo.sales_channels(id) ON DELETE SET NULL,
    metadata        JSONB       NOT NULL DEFAULT '{}',
    erstellt_am     TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shipping_options_active ON sebo.shipping_options(aktiv, land, region);
CREATE INDEX IF NOT EXISTS idx_shipping_options_channel ON sebo.shipping_options(sales_channel_id);

INSERT INTO sebo.shipping_options (name, handle, beschreibung, preis_cents, waehrung, land, provider, sales_channel_id)
SELECT 'Самовывоз Алматы', 'pickup-almaty', 'Pickup / Abholung', 0, 'KZT', 'KZ', 'manual', sc.id
FROM sebo.sales_channels sc WHERE sc.handle = 'website'
ON CONFLICT (handle) DO NOTHING;

INSERT INTO sebo.shipping_options (name, handle, beschreibung, preis_cents, waehrung, land, provider, sales_channel_id)
SELECT 'Стандартная доставка KZ', 'standard-kz', 'Standard delivery in Kazakhstan', 0, 'KZT', 'KZ', 'manual', sc.id
FROM sebo.sales_channels sc WHERE sc.handle = 'website'
ON CONFLICT (handle) DO NOTHING;

-- Optional links from orders/drafts to the new commerce layer.
ALTER TABLE sebo.orders
  ADD COLUMN IF NOT EXISTS sales_channel_id UUID REFERENCES sebo.sales_channels(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS shipping_option_id UUID REFERENCES sebo.shipping_options(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS price_list_id UUID REFERENCES sebo.price_lists(id) ON DELETE SET NULL;

ALTER TABLE sebo.draft_orders
  ADD COLUMN IF NOT EXISTS sales_channel_id UUID REFERENCES sebo.sales_channels(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS shipping_option_id UUID REFERENCES sebo.shipping_options(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS price_list_id UUID REFERENCES sebo.price_lists(id) ON DELETE SET NULL;
