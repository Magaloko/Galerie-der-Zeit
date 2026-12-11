-- ---------------------------------------------------------------------------
-- Migration 095: Medusa-style Commerce Foundation Settings
-- ---------------------------------------------------------------------------
-- Adds idempotent admin-visible foundation defaults and payment provider
-- configs without changing live checkout behavior or storing secrets.

CREATE TABLE IF NOT EXISTS sebo.commerce_foundation_settings (
    key             VARCHAR(120) PRIMARY KEY,
    value           TEXT NOT NULL,
    scope           VARCHAR(50) NOT NULL DEFAULT 'global',
    beschreibung    TEXT,
    metadata        JSONB NOT NULL DEFAULT '{}',
    erstellt_am     TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sebo.payment_provider_configs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider        VARCHAR(80) NOT NULL UNIQUE,
    display_name    VARCHAR(160) NOT NULL,
    typ             VARCHAR(40) NOT NULL DEFAULT 'manual'
                    CHECK (typ IN ('manual','card','wallet','bank_transfer','local','other')),
    waehrung        CHAR(3) NOT NULL DEFAULT 'USD',
    aktiv           BOOLEAN NOT NULL DEFAULT true,
    capture_mode    VARCHAR(20) NOT NULL DEFAULT 'manual'
                    CHECK (capture_mode IN ('manual','automatic')),
    refund_mode     VARCHAR(20) NOT NULL DEFAULT 'manual'
                    CHECK (refund_mode IN ('manual','automatic','unsupported')),
    requires_reference BOOLEAN NOT NULL DEFAULT false,
    metadata        JSONB NOT NULL DEFAULT '{}',
    erstellt_am     TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_provider_configs_active
  ON sebo.payment_provider_configs(aktiv, provider);

INSERT INTO sebo.payment_provider_configs
  (provider, display_name, typ, waehrung, aktiv, capture_mode, refund_mode, requires_reference, metadata)
VALUES
  ('manual', 'Manual / Vor Ort', 'manual', 'KZT', true, 'manual', 'manual', false, '{"source":"migration_095"}'::jsonb),
  ('stripe', 'Stripe', 'card', 'KZT', true, 'automatic', 'manual', true, '{"source":"migration_095"}'::jsonb),
  ('telegram', 'Telegram Payments', 'wallet', 'KZT', true, 'automatic', 'manual', true, '{"source":"migration_095"}'::jsonb),
  ('kaspi', 'Kaspi.kz', 'local', 'KZT', true, 'automatic', 'manual', true, '{"source":"migration_095"}'::jsonb),
  ('bank_transfer', 'Bank Transfer', 'bank_transfer', 'KZT', true, 'manual', 'manual', true, '{"source":"migration_095"}'::jsonb)
ON CONFLICT (provider) DO NOTHING;

INSERT INTO sebo.commerce_foundation_settings (key, value, scope, beschreibung, metadata)
VALUES
  ('default_sales_channel_handle', 'website', 'checkout', 'Default Sales Channel handle for website checkout', '{"source":"migration_095"}'::jsonb),
  ('default_stock_location_code', 'gdt-main', 'inventory', 'Default Stock Location code', '{"source":"migration_095"}'::jsonb),
  ('default_delivery_profile_handle', 'default-shipping', 'shipping', 'Default Delivery Profile handle', '{"source":"migration_095"}'::jsonb),
  ('default_tax_region_handle', 'kz-vat', 'tax', 'Default Tax Region handle', '{"source":"migration_095"}'::jsonb),
  ('default_payment_provider', 'manual', 'payment', 'Default manual payment provider', '{"source":"migration_095"}'::jsonb)
ON CONFLICT (key) DO NOTHING;
