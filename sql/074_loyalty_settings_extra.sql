-- 074_loyalty_settings_extra.sql
-- Zusätzliche Settings-Keys, die das Admin-Formular erwartet.

INSERT INTO sebo.loyalty_settings (key, value)
VALUES
  ('max_redeem_percent', '50'),
  ('points_per_eur_cent', '0'),
  ('level_silver_threshold', '0'),
  ('level_gold_threshold', '500'),
  ('level_platinum_threshold', '1500')
ON CONFLICT (key) DO NOTHING;
