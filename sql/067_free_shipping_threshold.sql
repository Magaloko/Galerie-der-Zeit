-- sql/067_free_shipping_threshold.sql
-- Konfigurierbarer „kostenloser Versand ab"-Schwellwert (Anzeige im Warenkorb).
-- Seed der Key-Value-Zeile, damit das Admin-UPDATE (system-einstellungen.ts,
-- systemEinstellungAktualisieren = UPDATE, kein UPSERT) den Wert persistieren kann.
-- Default 5000000 = ₸50.000 (entspricht dem bisherigen Hardcode im Warenkorb).

INSERT INTO sebo.affiliate_einstellungen (schluessel, wert, beschreibung)
VALUES ('free_shipping_threshold_cents', '5000000', 'Kostenloser Versand ab (in Cents/Tiyn) — Anzeige im Warenkorb')
ON CONFLICT (schluessel) DO NOTHING;
