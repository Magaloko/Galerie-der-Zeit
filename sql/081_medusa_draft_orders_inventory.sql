-- ---------------------------------------------------------------------------
-- Migration 081: Medusa-style Draft Orders + Inventory Locations Foundation
-- ---------------------------------------------------------------------------
-- Native GalerieDuTemps implementation of Medusa concepts without replacing
-- the existing app: draft orders, stock locations, inventory level snapshots.

CREATE TABLE IF NOT EXISTS sebo.stock_locations (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(160) NOT NULL,
    code            VARCHAR(60)  UNIQUE NOT NULL,
    address         JSONB        NOT NULL DEFAULT '{}',
    is_default      BOOLEAN      NOT NULL DEFAULT false,
    aktiv           BOOLEAN      NOT NULL DEFAULT true,
    erstellt_am     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    aktualisiert_am TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_stock_locations_default
    ON sebo.stock_locations(is_default)
    WHERE is_default = true;

INSERT INTO sebo.stock_locations (name, code, address, is_default)
VALUES ('Galerie du Temps Lager', 'gdt-main', '{"country":"KZ"}'::jsonb, true)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS sebo.inventory_levels (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    produkt_id      UUID        NOT NULL REFERENCES sebo.produkte(id) ON DELETE CASCADE,
    location_id     UUID        NOT NULL REFERENCES sebo.stock_locations(id) ON DELETE CASCADE,
    stocked_quantity INTEGER    NOT NULL DEFAULT 0,
    reserved_quantity INTEGER   NOT NULL DEFAULT 0,
    incoming_quantity INTEGER   NOT NULL DEFAULT 0,
    metadata        JSONB       NOT NULL DEFAULT '{}',
    aktualisiert_am TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (produkt_id, location_id)
);

CREATE INDEX IF NOT EXISTS idx_inventory_levels_product ON sebo.inventory_levels(produkt_id);
CREATE INDEX IF NOT EXISTS idx_inventory_levels_location ON sebo.inventory_levels(location_id);

-- Backfill default inventory levels from the existing product stock.
INSERT INTO sebo.inventory_levels (produkt_id, location_id, stocked_quantity, reserved_quantity)
SELECT p.id, sl.id, GREATEST(p.lagerbestand, 0), 0
FROM sebo.produkte p
CROSS JOIN LATERAL (
  SELECT id FROM sebo.stock_locations WHERE is_default = true ORDER BY erstellt_am LIMIT 1
) sl
ON CONFLICT (produkt_id, location_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS sebo.draft_orders (
    id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    draft_number        SERIAL      UNIQUE,
    lead_id             UUID        REFERENCES sebo.leads(id) ON DELETE SET NULL,
    customer_id         UUID        REFERENCES sebo.customers(id) ON DELETE SET NULL,
    customer_email      CITEXT      NOT NULL,
    customer_name       VARCHAR(200),
    status              VARCHAR(20) NOT NULL DEFAULT 'open'
                        CHECK (status IN ('open','sent','converted','cancelled')),
    subtotal_cents      INTEGER     NOT NULL DEFAULT 0,
    rabatt_cents        INTEGER     NOT NULL DEFAULT 0,
    versand_cents       INTEGER     NOT NULL DEFAULT 0,
    tax_total_cents     INTEGER     NOT NULL DEFAULT 0,
    total_cents         INTEGER     NOT NULL DEFAULT 0,
    waehrung            CHAR(3)     NOT NULL DEFAULT 'USD',
    billing_address     JSONB       NOT NULL DEFAULT '{}',
    shipping_address    JSONB       NOT NULL DEFAULT '{}',
    versandart          VARCHAR(50),
    interne_notiz       TEXT,
    kunden_notiz        TEXT,
    metadata            JSONB       NOT NULL DEFAULT '{}',
    converted_order_id  UUID        REFERENCES sebo.orders(id) ON DELETE SET NULL,
    erstellt_von        UUID        REFERENCES sebo.benutzer(id) ON DELETE SET NULL,
    erstellt_am         TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_draft_orders_status ON sebo.draft_orders(status, erstellt_am DESC);
CREATE INDEX IF NOT EXISTS idx_draft_orders_customer ON sebo.draft_orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_draft_orders_lead ON sebo.draft_orders(lead_id);

CREATE TABLE IF NOT EXISTS sebo.draft_order_items (
    id                 UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    draft_order_id     UUID        NOT NULL REFERENCES sebo.draft_orders(id) ON DELETE CASCADE,
    produkt_id         UUID        REFERENCES sebo.produkte(id) ON DELETE SET NULL,
    produkt_name       VARCHAR(300) NOT NULL,
    produkt_slug       VARCHAR(350),
    produkt_bild_url   VARCHAR(500),
    menge              INTEGER     NOT NULL CHECK (menge > 0),
    einzelpreis_cents  INTEGER     NOT NULL CHECK (einzelpreis_cents >= 0),
    rabatt_cents       INTEGER     NOT NULL DEFAULT 0,
    tax_rate           NUMERIC(5,2) NOT NULL DEFAULT 12.00,
    tax_amount_cents   INTEGER     NOT NULL DEFAULT 0,
    tax_exempt         BOOLEAN     NOT NULL DEFAULT false,
    zeile_total_cents  INTEGER     NOT NULL,
    metadata           JSONB       NOT NULL DEFAULT '{}',
    erstellt_am        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_draft_order_items_draft ON sebo.draft_order_items(draft_order_id);
CREATE INDEX IF NOT EXISTS idx_draft_order_items_product ON sebo.draft_order_items(produkt_id);
