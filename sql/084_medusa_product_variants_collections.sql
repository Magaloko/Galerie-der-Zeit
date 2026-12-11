-- ---------------------------------------------------------------------------
-- Migration 084: Medusa-style Product Options, Variants and Collections
-- ---------------------------------------------------------------------------
-- Additive product model layer. Existing simple products remain valid; variants
-- and collections can be added gradually for watch sizes/materials/condition etc.

CREATE TABLE IF NOT EXISTS sebo.product_collections (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    title           VARCHAR(180) NOT NULL,
    handle          VARCHAR(100) UNIQUE NOT NULL,
    beschreibung    TEXT,
    aktiv           BOOLEAN     NOT NULL DEFAULT true,
    metadata        JSONB       NOT NULL DEFAULT '{}',
    erstellt_am     TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_product_collections_active ON sebo.product_collections(aktiv, title);

CREATE TABLE IF NOT EXISTS sebo.product_collection_products (
    collection_id UUID NOT NULL REFERENCES sebo.product_collections(id) ON DELETE CASCADE,
    produkt_id    UUID NOT NULL REFERENCES sebo.produkte(id) ON DELETE CASCADE,
    sortierung    INTEGER NOT NULL DEFAULT 0,
    erstellt_am   TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (collection_id, produkt_id)
);

CREATE INDEX IF NOT EXISTS idx_product_collection_products_product ON sebo.product_collection_products(produkt_id);

CREATE TABLE IF NOT EXISTS sebo.product_options (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    produkt_id      UUID        NOT NULL REFERENCES sebo.produkte(id) ON DELETE CASCADE,
    title           VARCHAR(120) NOT NULL,
    handle          VARCHAR(80)  NOT NULL,
    sortierung      INTEGER      NOT NULL DEFAULT 0,
    metadata        JSONB        NOT NULL DEFAULT '{}',
    erstellt_am     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    UNIQUE (produkt_id, handle)
);

CREATE INDEX IF NOT EXISTS idx_product_options_product ON sebo.product_options(produkt_id, sortierung);

CREATE TABLE IF NOT EXISTS sebo.product_option_values (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    option_id       UUID        NOT NULL REFERENCES sebo.product_options(id) ON DELETE CASCADE,
    value           VARCHAR(160) NOT NULL,
    sortierung      INTEGER      NOT NULL DEFAULT 0,
    metadata        JSONB        NOT NULL DEFAULT '{}',
    erstellt_am     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    UNIQUE (option_id, value)
);

CREATE INDEX IF NOT EXISTS idx_product_option_values_option ON sebo.product_option_values(option_id, sortierung);

CREATE TABLE IF NOT EXISTS sebo.product_variants (
    id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    produkt_id          UUID        NOT NULL REFERENCES sebo.produkte(id) ON DELETE CASCADE,
    title               VARCHAR(200) NOT NULL,
    sku                 VARCHAR(120),
    barcode             VARCHAR(120),
    preis_cents         INTEGER,
    waehrung            CHAR(3),
    inventory_quantity  INTEGER     NOT NULL DEFAULT 0,
    allow_backorder     BOOLEAN     NOT NULL DEFAULT false,
    manage_inventory    BOOLEAN     NOT NULL DEFAULT true,
    aktiv               BOOLEAN     NOT NULL DEFAULT true,
    option_values       JSONB       NOT NULL DEFAULT '{}',
    metadata            JSONB       NOT NULL DEFAULT '{}',
    erstellt_am         TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am     TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (produkt_id, sku)
);

CREATE INDEX IF NOT EXISTS idx_product_variants_product ON sebo.product_variants(produkt_id, aktiv);
CREATE INDEX IF NOT EXISTS idx_product_variants_sku ON sebo.product_variants(sku) WHERE sku IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_product_variants_options_gin ON sebo.product_variants USING GIN (option_values);

-- Seed common option presets as metadata-only collection records for admin reference.
INSERT INTO sebo.product_collections (title, handle, beschreibung, metadata)
VALUES
  ('Vintage Watches', 'vintage-watches', 'Curated vintage watch collection', '{"source":"migration_084","preset":true}'::jsonb),
  ('Jewellery', 'jewellery', 'Jewellery and accessories', '{"source":"migration_084","preset":true}'::jsonb)
ON CONFLICT (handle) DO NOTHING;
