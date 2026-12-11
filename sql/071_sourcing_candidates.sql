-- ────────────────────────────────────────────────────────────────────────────
-- 071_sourcing_candidates.sql
-- Ankaufsvorbewertung für Vinted-/Willhaben-/andere Fundstücke.
-- Kurse werden pro Candidate als Snapshot gespeichert, damit historische
-- Margen auch nach späteren Wechselkursänderungen nachvollziehbar bleiben.
-- ────────────────────────────────────────────────────────────────────────────

-- CI-/Self-Hosted-Postgres hat kein Supabase-auth-Schema. Idempotenter Stub.
CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.role()
RETURNS TEXT AS $$
BEGIN
  RETURN current_setting('role', true);
END;
$$ LANGUAGE plpgsql IMMUTABLE;

CREATE TABLE IF NOT EXISTS sebo.sourcing_candidates (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_platform          TEXT NOT NULL
    CHECK (source_platform IN ('vinted','willhaben','instagram','flohmarkt','haendler','privat','sonst')),
  source_url               TEXT NOT NULL,
  titel                    VARCHAR(200) NOT NULL,
  kategorie_id             INTEGER REFERENCES sebo.kategorien(id) ON DELETE SET NULL,
  asking_price             NUMERIC(12,2) NOT NULL CHECK (asking_price > 0),
  asking_currency          VARCHAR(3) NOT NULL CHECK (asking_currency IN ('KZT','EUR','USD','RUB')),
  asking_rate_to_kzt       NUMERIC(14,6) NOT NULL CHECK (asking_rate_to_kzt > 0),
  shipping_cost            NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (shipping_cost >= 0),
  shipping_currency        VARCHAR(3) NOT NULL CHECK (shipping_currency IN ('KZT','EUR','USD','RUB')),
  shipping_rate_to_kzt     NUMERIC(14,6) NOT NULL CHECK (shipping_rate_to_kzt > 0),
  estimated_sale_price     NUMERIC(12,2) NOT NULL CHECK (estimated_sale_price > 0),
  sale_currency            VARCHAR(3) NOT NULL CHECK (sale_currency IN ('KZT','EUR','USD','RUB')),
  sale_rate_to_kzt         NUMERIC(14,6) NOT NULL CHECK (sale_rate_to_kzt > 0),
  status                   TEXT NOT NULL DEFAULT 'candidate'
    CHECK (status IN ('candidate','researching','waiting_for_seller','buy_now','rejected','purchased','received')),
  notizen                  TEXT,
  erstellt_von             UUID REFERENCES sebo.benutzer(id) ON DELETE SET NULL,
  erstellt_am              TIMESTAMPTZ NOT NULL DEFAULT now(),
  aktualisiert_am          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sourcing_candidates_status
  ON sebo.sourcing_candidates(status, erstellt_am DESC);
CREATE INDEX IF NOT EXISTS idx_sourcing_candidates_platform
  ON sebo.sourcing_candidates(source_platform, erstellt_am DESC);
CREATE INDEX IF NOT EXISTS idx_sourcing_candidates_kategorie
  ON sebo.sourcing_candidates(kategorie_id)
  WHERE kategorie_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_sourcing_candidates_updated ON sebo.sourcing_candidates;
CREATE TRIGGER trg_sourcing_candidates_updated
  BEFORE UPDATE ON sebo.sourcing_candidates
  FOR EACH ROW EXECUTE FUNCTION sebo.update_aktualisiert_am();

COMMENT ON TABLE sebo.sourcing_candidates IS
  'Interne Ankaufsvorbewertung mit Quell-Link, Kurs-Snapshots und Entscheidungsstatus.';

ALTER TABLE sebo.sourcing_candidates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sourcing_candidates_service_only ON sebo.sourcing_candidates;
CREATE POLICY sourcing_candidates_service_only ON sebo.sourcing_candidates
  FOR ALL
  USING      (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');
