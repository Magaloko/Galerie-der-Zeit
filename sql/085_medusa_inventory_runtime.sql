-- ---------------------------------------------------------------------------
-- Migration 085: Medusa-style Inventory Runtime
-- ---------------------------------------------------------------------------
-- Turns inventory_levels from admin/reporting data into checkout/order runtime
-- infrastructure: sales channels resolve to stock locations and orders create
-- auditable inventory reservations.

CREATE TABLE IF NOT EXISTS sebo.sales_channel_stock_locations (
    sales_channel_id UUID NOT NULL REFERENCES sebo.sales_channels(id) ON DELETE CASCADE,
    location_id      UUID NOT NULL REFERENCES sebo.stock_locations(id) ON DELETE CASCADE,
    priority         INTEGER NOT NULL DEFAULT 0,
    aktiv            BOOLEAN NOT NULL DEFAULT true,
    metadata         JSONB   NOT NULL DEFAULT '{}',
    erstellt_am      TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (sales_channel_id, location_id)
);

CREATE INDEX IF NOT EXISTS idx_sales_channel_stock_locations_active
    ON sebo.sales_channel_stock_locations(sales_channel_id, aktiv, priority);

INSERT INTO sebo.sales_channel_stock_locations (sales_channel_id, location_id, priority, metadata)
SELECT sc.id, sl.id, 0, '{"source":"migration_085"}'::jsonb
FROM sebo.sales_channels sc
CROSS JOIN LATERAL (
  SELECT id FROM sebo.stock_locations WHERE is_default = true ORDER BY erstellt_am LIMIT 1
) sl
WHERE sc.handle IN ('website', 'telegram', 'admin')
ON CONFLICT (sales_channel_id, location_id) DO NOTHING;

-- Ensure newly-added products that predate inventory runtime have levels.
INSERT INTO sebo.inventory_levels (produkt_id, location_id, stocked_quantity, reserved_quantity)
SELECT p.id, sl.id, GREATEST(p.lagerbestand, 0), 0
FROM sebo.produkte p
CROSS JOIN LATERAL (
  SELECT id FROM sebo.stock_locations WHERE is_default = true ORDER BY erstellt_am LIMIT 1
) sl
ON CONFLICT (produkt_id, location_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS sebo.inventory_reservations (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id        UUID NOT NULL REFERENCES sebo.orders(id) ON DELETE CASCADE,
    order_item_id   UUID REFERENCES sebo.order_items(id) ON DELETE SET NULL,
    produkt_id      UUID REFERENCES sebo.produkte(id) ON DELETE SET NULL,
    variant_id      UUID REFERENCES sebo.product_variants(id) ON DELETE SET NULL,
    location_id     UUID NOT NULL REFERENCES sebo.stock_locations(id) ON DELETE RESTRICT,
    quantity        INTEGER NOT NULL CHECK (quantity > 0),
    status          VARCHAR(20) NOT NULL DEFAULT 'active'
                    CHECK (status IN ('active','released','fulfilled','expired')),
    metadata        JSONB NOT NULL DEFAULT '{}',
    erstellt_am     TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inventory_reservations_order
    ON sebo.inventory_reservations(order_id, status);
CREATE INDEX IF NOT EXISTS idx_inventory_reservations_product
    ON sebo.inventory_reservations(produkt_id, status);
CREATE INDEX IF NOT EXISTS idx_inventory_reservations_location
    ON sebo.inventory_reservations(location_id, status);
