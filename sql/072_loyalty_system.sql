-- =============================================================================
-- 072_loyalty_system.sql — Kunden-Loyalty-/Bonus-System
-- =============================================================================
--
-- Integriert ein Punkte- & Stufen-System für Galerie du Temps.
-- Inspiration: dadakaev10-sketch/membercard (Real Beauty Membercard)
--
-- Features:
--   - Punkte pro Bestellung (konfigurierbar)
--   - Mitgliedschaftsstufen: silver / gold / platinum
--   - Punkte-Historie (Audit-Trail)
--   - Punkte-Einlösung in Orders
--   - Atomic Updates gegen Race Conditions
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Kundentabelle erweitern
-- ---------------------------------------------------------------------------
ALTER TABLE sebo.customers
  ADD COLUMN IF NOT EXISTS loyalty_points          INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS loyalty_level           VARCHAR(20) NOT NULL DEFAULT 'silver'
    CHECK (loyalty_level IN ('silver','gold','platinum')),
  ADD COLUMN IF NOT EXISTS loyalty_points_lifetime INTEGER NOT NULL DEFAULT 0;

COMMENT ON COLUMN sebo.customers.loyalty_points          IS 'Aktuell verfügbare Punkte';
COMMENT ON COLUMN sebo.customers.loyalty_level          IS 'Mitgliedschaftsstufe';
COMMENT ON COLUMN sebo.customers.loyalty_points_lifetime IS 'Lifetime-Punkte (für Stufen-Berechnung)';

CREATE INDEX IF NOT EXISTS idx_customers_loyalty
  ON sebo.customers(loyalty_level, loyalty_points);

-- ---------------------------------------------------------------------------
-- 2. Punkte-Historie (Audit-Trail + Idempotenz)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sebo.loyalty_points_history (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id     UUID NOT NULL REFERENCES sebo.customers(id) ON DELETE CASCADE,
  order_id        UUID REFERENCES sebo.orders(id) ON DELETE SET NULL,
  points_change   INTEGER NOT NULL,
  reason          VARCHAR(50) NOT NULL
    CHECK (reason IN ('purchase','redeem','bonus','manual_add','manual_remove','level_upgrade','expire')),
  description     TEXT,
  created_by      UUID REFERENCES sebo.benutzer(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Maximal ein 'purchase' und ein 'redeem' pro Order
  CONSTRAINT loyalty_history_purchase_once UNIQUE NULLS NOT DISTINCT (customer_id, order_id, reason)
);

CREATE INDEX IF NOT EXISTS idx_loyalty_history_customer
  ON sebo.loyalty_points_history(customer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_loyalty_history_order
  ON sebo.loyalty_points_history(order_id);

-- ---------------------------------------------------------------------------
-- 3. Loyalty-Einstellungen (konfigurierbar)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sebo.loyalty_settings (
  key             VARCHAR(50) PRIMARY KEY,
  value           TEXT NOT NULL,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO sebo.loyalty_settings (key, value) VALUES
  ('points_per_euro', '1'),        -- 1€ = 1 Punkt (auf Cent-Basis umgerechnet)
  ('min_points_redeem', '100'),    -- Ab 100 Punkten einlösbar
  ('points_value_cents', '100'),   -- 1 Punkt = 1 Cent → 100 Punkte = 1€
  ('silver_threshold', '0'),         -- ab 0 Punkte Silber
  ('gold_threshold', '500'),         -- ab 500 Punkte Gold
  ('platinum_threshold', '1500')    -- ab 1500 Punkte Platinum
ON CONFLICT (key) DO NOTHING;

-- Auto-Update von updated_at
CREATE OR REPLACE FUNCTION sebo.loyalty_settings_touch()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_loyalty_settings_touch ON sebo.loyalty_settings;
CREATE TRIGGER trg_loyalty_settings_touch
  BEFORE UPDATE ON sebo.loyalty_settings
  FOR EACH ROW EXECUTE FUNCTION sebo.loyalty_settings_touch();

-- ---------------------------------------------------------------------------
-- 4. Order erweitern um Punkte-Einlösung
-- ---------------------------------------------------------------------------
ALTER TABLE sebo.orders
  ADD COLUMN IF NOT EXISTS loyalty_points_earned   INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS loyalty_points_redeemed INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS loyalty_discount_cents  INTEGER NOT NULL DEFAULT 0;

COMMENT ON COLUMN sebo.orders.loyalty_points_earned   IS 'Für diese Order gutgeschriebene Punkte';
COMMENT ON COLUMN sebo.orders.loyalty_points_redeemed IS 'In dieser Order eingelöste Punkte';
COMMENT ON COLUMN sebo.orders.loyalty_discount_cents  IS 'Rabatt in Cent durch Punkte-Einlösung';

-- ---------------------------------------------------------------------------
-- 5. Trigger-Funktion: Aktualisiert lifetime_points / level bei Punkte-Änderung
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sebo.loyalty_customer_sync()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  lifetime INTEGER;
  level_val VARCHAR(20);
  gold_threshold INTEGER;
  platinum_threshold INTEGER;
BEGIN
  -- Lifetime-Punkte = Summe aller positiven Historie-Einträge
  SELECT COALESCE(SUM(points_change), 0)
    INTO lifetime
    FROM sebo.loyalty_points_history
   WHERE customer_id = NEW.customer_id AND points_change > 0;

  -- Thresholds aus Settings
  SELECT value::int INTO gold_threshold     FROM sebo.loyalty_settings WHERE key = 'gold_threshold';
  SELECT value::int INTO platinum_threshold FROM sebo.loyalty_settings WHERE key = 'platinum_threshold';

  -- Level bestimmen
  IF lifetime >= platinum_threshold THEN
    level_val := 'platinum';
  ELSIF lifetime >= gold_threshold THEN
    level_val := 'gold';
  ELSE
    level_val := 'silver';
  END IF;

  -- Customer-Record aktualisieren
  UPDATE sebo.customers
     SET loyalty_points_lifetime = lifetime,
         loyalty_level = level_val,
         aktualisiert_am = now()
   WHERE id = NEW.customer_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_loyalty_customer_sync ON sebo.loyalty_points_history;
CREATE TRIGGER trg_loyalty_customer_sync
  AFTER INSERT ON sebo.loyalty_points_history
  FOR EACH ROW EXECUTE FUNCTION sebo.loyalty_customer_sync();

-- =============================================================================
-- ENDE 072_loyalty_system.sql
-- =============================================================================
