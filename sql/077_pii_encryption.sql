-- sql/077_pii_encryption.sql
-- Phase 1 „maximal sicher“: personenbezogene Daten verschlüsselt speichern.
-- Es werden neue Spalten angelegt; alte plain-Spalten bleiben als Fallback
-- erhalten, bis eine spätere Migration die Daten migriert und löscht.
--
-- Verschlüsselung erfolgt App-seitig (AES-256-GCM) mit PII_ENCRYPTION_KEY.
-- E-Mail bleibt plain (Login/Index), wird aber in einem separaten Schritt
-- zusätzlich gehasht für Deduplizierung / Suche vorbereitet.

-- customers -----------------------------------------------------------------
ALTER TABLE sebo.customers
  ADD COLUMN IF NOT EXISTS billing_address_encrypted  TEXT,
  ADD COLUMN IF NOT EXISTS shipping_address_encrypted TEXT,
  ADD COLUMN IF NOT EXISTS telefon_encrypted          TEXT;

COMMENT ON COLUMN sebo.customers.billing_address_encrypted  IS 'AES-256-GCM JSON, App-Key';
COMMENT ON COLUMN sebo.customers.shipping_address_encrypted IS 'AES-256-GCM JSON, App-Key';
COMMENT ON COLUMN sebo.customers.telefon_encrypted          IS 'AES-256-GCM, App-Key';

-- orders --------------------------------------------------------------------
ALTER TABLE sebo.orders
  ADD COLUMN IF NOT EXISTS billing_address_encrypted  TEXT,
  ADD COLUMN IF NOT EXISTS shipping_address_encrypted TEXT,
  ADD COLUMN IF NOT EXISTS iin_snapshot_encrypted     TEXT,
  ADD COLUMN IF NOT EXISTS bin_snapshot_encrypted     TEXT;

COMMENT ON COLUMN sebo.orders.billing_address_encrypted  IS 'AES-256-GCM JSON, App-Key';
COMMENT ON COLUMN sebo.orders.shipping_address_encrypted IS 'AES-256-GCM JSON, App-Key';
COMMENT ON COLUMN sebo.orders.iin_snapshot_encrypted     IS 'AES-256-GCM, App-Key';
COMMENT ON COLUMN sebo.orders.bin_snapshot_encrypted     IS 'AES-256-GCM, App-Key';

-- Indexe auf die neuen Spalten brauchen wir nicht, weil verschlüsselte Werte
-- nicht durchsucht werden. Suche / Filter läuft weiterhin über E-Mail, Kunden-
-- nummer und Order-Nummer.
