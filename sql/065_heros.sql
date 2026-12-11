-- sql/065_heros.sql
-- Hero-Slides für die Homepage. Mehrere aktive Heros → Slider mit Auto-Advance.

-- CI-/Self-Hosted-Postgres hat kein Supabase-auth-Schema. Wir stellen idempotent
-- ein Minimal-Auth-Schema bereit, damit RLS-Policies mit auth.role() in CI und
-- Production (Supabase) gleichermaßen funktionieren.
CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.role()
RETURNS TEXT AS $$
BEGIN
  RETURN current_setting('role', true);
END;
$$ LANGUAGE plpgsql IMMUTABLE;

CREATE TABLE IF NOT EXISTS sebo.heros (
  id                 SERIAL PRIMARY KEY,
  name               TEXT NOT NULL DEFAULT '',      -- interner Admin-Name (nicht öffentlich)
  aktiv              BOOLEAN NOT NULL DEFAULT true,
  position           INTEGER NOT NULL DEFAULT 0,    -- ASC Sortierung
  hintergrund_url    TEXT NOT NULL DEFAULT '',      -- /uploads/... oder extern
  hintergrund_poster TEXT,                          -- Poster-Bild für Video (optional)
  eyebrow            TEXT NOT NULL DEFAULT '',
  titel_oben         TEXT NOT NULL DEFAULT '',      -- Zeile 1 (Italiana)
  titel_unten        TEXT NOT NULL DEFAULT '',      -- Zeile 2 (Italiana)
  untertitel         TEXT NOT NULL DEFAULT '',      -- italic serif
  cta1_text          TEXT NOT NULL DEFAULT '',
  cta1_href          TEXT NOT NULL DEFAULT '/katalog',
  cta2_text          TEXT,
  cta2_href          TEXT,
  erstellt_am        TIMESTAMPTZ NOT NULL DEFAULT now(),
  aktualisiert_am    TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE sebo.heros ENABLE ROW LEVEL SECURITY;

-- Öffentlich lesbar (für Homepage)
CREATE POLICY heros_public_read ON sebo.heros
  FOR SELECT USING (true);

-- Nur Service-Role kann schreiben (Server Actions laufen server-seitig)
CREATE POLICY heros_service_write ON sebo.heros
  FOR ALL USING (auth.role() = 'service_role');

-- Seed: aktuellen Hero aus marketing_strings übernehmen
INSERT INTO sebo.heros
  (name, aktiv, position, hintergrund_url, eyebrow, titel_oben, titel_unten, untertitel, cta1_text, cta1_href, cta2_text, cta2_href)
VALUES
  ('Galerie der Zeit — Main Hero', true, 0,
   '/images/hero-stack-1.jpg',
   'European Vintage Gallery · Vienna',
   'Galerie', 'der Zeit',
   'Every object is a witness to its era',
   'Explore Collection', '/katalog',
   'About the Gallery', '/about');

-- Fix (Code-Review 2026-06-01): BEFORE UPDATE trigger für aktualisiert_am
DROP TRIGGER IF EXISTS trg_heros_touch ON sebo.heros;
CREATE TRIGGER trg_heros_touch
  BEFORE UPDATE ON sebo.heros
  FOR EACH ROW EXECUTE FUNCTION sebo.update_aktualisiert_am();

-- Fix (Code-Review 2026-06-01): WITH CHECK auf Write-Policy
DROP POLICY IF EXISTS heros_service_write ON sebo.heros;
CREATE POLICY heros_service_write ON sebo.heros
  FOR ALL
  USING      (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

-- Fix (Code-Review 2026-06-01): Composite-Index für aktiv+position-Queries
CREATE INDEX IF NOT EXISTS idx_heros_aktiv_position
  ON sebo.heros (aktiv, position);
