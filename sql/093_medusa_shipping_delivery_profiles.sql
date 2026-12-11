-- ---------------------------------------------------------------------------
-- Migration 093: Medusa-style Shipping Delivery Profiles
-- ---------------------------------------------------------------------------
-- Adds delivery profiles and richer provider metadata without changing existing
-- checkout behaviour. Existing shipping_options stay valid.

CREATE TABLE IF NOT EXISTS sebo.delivery_profiles (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(160) NOT NULL,
    handle          VARCHAR(80) NOT NULL UNIQUE,
    beschreibung    TEXT,
    typ             VARCHAR(40) NOT NULL DEFAULT 'shipping'
                    CHECK (typ IN ('shipping','pickup','digital','custom')),
    provider        VARCHAR(80) NOT NULL DEFAULT 'manual',
    aktiv           BOOLEAN NOT NULL DEFAULT true,
    is_default      BOOLEAN NOT NULL DEFAULT false,
    metadata        JSONB NOT NULL DEFAULT '{}',
    erstellt_am     TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_delivery_profiles_one_default
  ON sebo.delivery_profiles(is_default)
  WHERE is_default = true;

INSERT INTO sebo.delivery_profiles (name, handle, beschreibung, typ, provider, is_default, metadata)
VALUES ('Default Shipping', 'default-shipping', 'Default delivery profile for physical products', 'shipping', 'manual', true, '{"source":"migration_093"}'::jsonb)
ON CONFLICT (handle) DO NOTHING;

ALTER TABLE sebo.shipping_options
  ADD COLUMN IF NOT EXISTS delivery_profile_id UUID REFERENCES sebo.delivery_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS fulfillment_provider VARCHAR(80),
  ADD COLUMN IF NOT EXISTS service_level VARCHAR(80),
  ADD COLUMN IF NOT EXISTS requires_tracking BOOLEAN NOT NULL DEFAULT false;

UPDATE sebo.shipping_options so
SET delivery_profile_id = COALESCE(so.delivery_profile_id, dp.id),
    fulfillment_provider = COALESCE(so.fulfillment_provider, so.provider),
    service_level = COALESCE(so.service_level, so.handle)
FROM sebo.delivery_profiles dp
WHERE dp.handle = 'default-shipping'
  AND so.delivery_profile_id IS NULL;

ALTER TABLE sebo.fulfillments
  ADD COLUMN IF NOT EXISTS shipping_option_id UUID REFERENCES sebo.shipping_options(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS delivery_profile_id UUID REFERENCES sebo.delivery_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS service_level VARCHAR(80);

CREATE INDEX IF NOT EXISTS idx_shipping_options_delivery_profile
  ON sebo.shipping_options(delivery_profile_id, aktiv);
CREATE INDEX IF NOT EXISTS idx_fulfillments_shipping_context
  ON sebo.fulfillments(order_id, shipping_option_id, delivery_profile_id);
