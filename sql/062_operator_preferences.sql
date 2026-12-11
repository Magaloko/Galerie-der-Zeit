-- ────────────────────────────────────────────────────────────────────────────
-- 062_operator_preferences.sql
-- Operator-App-Einstellungen pro Benutzer (sebo.benutzer).
--
-- Speichert als JSONB:
--   • view_style : "tiles" | "list"            (Menü-Ansicht /app/menu)
--   • module_tabs: [key,key,key]               (3 mittlere Tab-Bar-Slots, Reihenfolge)
--
-- EINE JSONB-Spalte statt eigener Tabelle: 1:1 zum Benutzer, alles zusammen lad-/
-- speicherbar. NOT NULL + konstanter DEFAULT → Postgres legt die Spalte als reine
-- Metadaten-Operation an (kein Table-Rewrite), additiv & risikoarm.
-- ────────────────────────────────────────────────────────────────────────────

ALTER TABLE sebo.benutzer
  ADD COLUMN IF NOT EXISTS operator_preferences JSONB
    NOT NULL DEFAULT '{"view_style":"tiles","module_tabs":["bestellungen","kunden","leads"]}'::jsonb;

COMMENT ON COLUMN sebo.benutzer.operator_preferences IS
  'Operator-App-Prefs: {view_style:"tiles"|"list", module_tabs:[string,string,string]}';
