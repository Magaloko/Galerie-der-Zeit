-- ---------------------------------------------------------------------------
-- Migration 083: Medusa-style Promotion Campaigns
-- ---------------------------------------------------------------------------
-- Keeps existing sebo.coupons intact and adds Medusa-like campaign grouping.

CREATE TABLE IF NOT EXISTS sebo.promotion_campaigns (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(160) NOT NULL,
    handle          VARCHAR(80)  UNIQUE NOT NULL,
    beschreibung    TEXT,
    starts_at       TIMESTAMPTZ,
    ends_at         TIMESTAMPTZ,
    budget_cents    INTEGER,
    waehrung        CHAR(3)      NOT NULL DEFAULT 'USD',
    aktiv           BOOLEAN      NOT NULL DEFAULT true,
    metadata        JSONB        NOT NULL DEFAULT '{}',
    erstellt_am     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    aktualisiert_am TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_promotion_campaigns_active
    ON sebo.promotion_campaigns(aktiv, starts_at, ends_at);

ALTER TABLE sebo.coupons
  ADD COLUMN IF NOT EXISTS campaign_id UUID REFERENCES sebo.promotion_campaigns(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS sales_channel_id UUID REFERENCES sebo.sales_channels(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_coupons_campaign ON sebo.coupons(campaign_id);
CREATE INDEX IF NOT EXISTS idx_coupons_sales_channel ON sebo.coupons(sales_channel_id);

INSERT INTO sebo.promotion_campaigns (name, handle, beschreibung, waehrung, metadata)
VALUES ('Default Promotions', 'default-promotions', 'Default campaign for legacy coupon codes', 'KZT', '{"source":"migration_083"}'::jsonb)
ON CONFLICT (handle) DO NOTHING;
