-- ────────────────────────────────────────────────────────────────────────────
-- 063_kategorie_attribute.sql
-- Kategorie-spezifische Produktattribute (admin-konfigurierbar, ohne Code).
--
-- Beispiel: Kategorie „Кольца" → Attribute Ringgröße(select, Pflicht),
-- Material(select, Pflicht), Steinart(text). Werte landen am Produkt in
-- produkte.meta->'attribute' (kein Schema-Migration je neuem Attribut).
--
-- Auflösung pro Produkt = Attribute der eigenen Kategorie + Eltern-Kette
-- (gemeinsame Schmuck-Attribute oben, typ-spezifische in der Unterkategorie);
-- bei gleichem attribut_key gewinnt die spezifischste (untergeordnete) Kategorie.
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS sebo.kategorie_attribute (
  id            SERIAL PRIMARY KEY,
  kategorie_id  INTEGER     NOT NULL REFERENCES sebo.kategorien(id) ON DELETE CASCADE,
  attribut_key  VARCHAR(50) NOT NULL,
  label         VARCHAR(100) NOT NULL,
  typ           VARCHAR(20) NOT NULL
                  CHECK (typ IN ('text','number','select','multiselect','boolean')),
  einheit       VARCHAR(16),                 -- z.B. "cm", "g"
  pflicht       BOOLEAN     NOT NULL DEFAULT false,
  optionen      JSONB,                       -- [{value,label}] für (multi)select
  sortierung    INTEGER     NOT NULL DEFAULT 0,
  aktiv         BOOLEAN     NOT NULL DEFAULT true,
  erstellt_am   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (kategorie_id, attribut_key)
);

CREATE INDEX IF NOT EXISTS idx_kategorie_attribute_kat
  ON sebo.kategorie_attribute (kategorie_id, sortierung);

COMMENT ON TABLE sebo.kategorie_attribute IS
  'Admin-konfigurierbare, kategorie-spezifische Produktattribute. Produktwerte in produkte.meta->attribute.';
