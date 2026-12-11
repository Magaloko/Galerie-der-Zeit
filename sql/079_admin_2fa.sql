-- sql/079_admin_2fa.sql
-- TOTP-2FA für Admin-/Superadmin-Accounts in sebo.benutzer.
-- Nur sebo.benutzer (Backend-Admins); Kunden/Affiliates bleiben unberührt.

ALTER TABLE sebo.benutzer
  ADD COLUMN IF NOT EXISTS totp_secret             TEXT,
  ADD COLUMN IF NOT EXISTS totp_aktiviert            BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS totp_backup_codes         TEXT[]  NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS totp_setup_started_at     TIMESTAMPTZ;

COMMENT ON COLUMN sebo.benutzer.totp_secret         IS 'Verschlüsseltes TOTP-Secret (AES-256-GCM)';
COMMENT ON COLUMN sebo.benutzer.totp_aktiviert       IS 'TRUE sobald 2FA aktiv erzwungen wird';
COMMENT ON COLUMN sebo.benutzer.totp_backup_codes    IS 'Array von gehashten Backup-Codes';
COMMENT ON COLUMN sebo.benutzer.totp_setup_started_at IS 'Zeitpunkt des QR-Code-Setups (unvollständige Setups)';
