-- sql/075_payment_settings.sql
-- Globale Payment-Gateway-Einstellungen (admin-configurierbar).
-- Wird von /admin/einstellungen/zahlungen verwaltet.

INSERT INTO sebo.affiliate_einstellungen (schluessel, wert, aktualisiert_am)
VALUES
  ('payment_stripe_checkout_enabled', 'false', now()),
  ('payment_stripe_checkout_mode',    'test',  now()),
  ('payment_paypal_enabled',          'false', now()),
  ('payment_paypal_client_id',        '',      now()),
  ('payment_paypal_client_secret',    '',      now()),
  ('payment_paypal_mode',             'sandbox', now()),
  ('payment_nowpayments_enabled',     'false', now()),
  ('payment_nowpayments_api_key',     '',      now()),
  ('payment_nowpayments_ipn_secret',  '',      now()),
  ('payment_nowpayments_payout_address', '',   now()),
  ('payment_nowpayments_environment', 'sandbox', now())
ON CONFLICT (schluessel) DO NOTHING;
