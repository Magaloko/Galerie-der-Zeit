-- sql/066_heros_inhalt_html.sql
-- Optionales Roh-HTML pro Hero-Slide.
-- Wenn gesetzt, rendert der HeroSlider dieses (serverseitig via sanitizeAdminHtml
-- sanitisierte) HTML als Overlay-Inhalt statt der strukturierten Felder
-- (eyebrow/titel/untertitel/cta). Leer/NULL = strukturierter Slide wie bisher.

ALTER TABLE sebo.heros
  ADD COLUMN IF NOT EXISTS inhalt_html TEXT;
