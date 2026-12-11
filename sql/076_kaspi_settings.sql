-- sql/076_kaspi_settings.sql
-- Default-Einstellungen für Kaspi Pay (Kazakhstan).
-- Keys werden später in Admin: Einstellungen → Оплата → Kaspi Pay gepflegt.

INSERT INTO sebo.affiliate_einstellungen (schluessel, wert, aktualisiert_am)
VALUES
  ('payment_kaspi_enabled',      'false', now()),
  ('payment_kaspi_mode',         'test',  now()),
  ('payment_kaspi_trade_point_id', '',   now()),
  ('payment_kaspi_api_key',      '',      now()),
  ('payment_kaspi_webhook_secret', '',    now())
ON CONFLICT (schluessel) DO NOTHING;
