-- ────────────────────────────────────────────────────────────────────────────
-- 068_operator_module_flags.sql
-- Globale An/Aus-Schalter für die Operator-Module (/app & /admin-Menüpunkte).
--
-- Getrennt von sebo.feature_flags (= Site-Features für den Shop): hier geht es
-- ausschließlich um die Sichtbarkeit/Erreichbarkeit der Operator-Bereiche.
--
-- Semantik: opt-out. FEHLENDE Zeile = Modul aktiv (Default an). Es wird nur eine
-- Zeile geschrieben, sobald ein Modul umgeschaltet wird. So bricht nichts, wenn
-- Code vor Migration (oder umgekehrt) deployed wird.
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS sebo.operator_module_flags (
  schluessel       text PRIMARY KEY,
  aktiviert        boolean NOT NULL DEFAULT true,
  aktualisiert_von text,
  aktualisiert_am  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE sebo.operator_module_flags IS
  'Globale An/Aus-Schalter für Operator-Module (app-modules.ts keys). Fehlende Zeile = aktiv.';
