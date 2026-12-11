-- 064: Setup-/Reset-Token-Spalten für Admin-Benutzer (sebo.benutzer)
--
-- Ermöglicht Magic-Link-Onboarding: Eine Admin-Einladung verschickt künftig einen
-- zeitlich begrenzten Einrichtungs-Link STATT eines Klartext-Passworts per Mail
-- (Audit-Backlog P2). Spaltennamen spiegeln das vorhandene Customer-Reset-Muster
-- (sebo.customers.password_reset_token / _expires).
--
-- Additiv & idempotent — gefahrlos mehrfach anwendbar.

ALTER TABLE sebo.benutzer
  ADD COLUMN IF NOT EXISTS password_reset_token   TEXT,
  ADD COLUMN IF NOT EXISTS password_reset_expires TIMESTAMPTZ;

-- Schneller Token-Lookup (nur belegte Tokens indizieren).
CREATE INDEX IF NOT EXISTS idx_benutzer_reset_token
  ON sebo.benutzer (password_reset_token)
  WHERE password_reset_token IS NOT NULL;
