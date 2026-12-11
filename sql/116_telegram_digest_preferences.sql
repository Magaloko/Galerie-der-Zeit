-- Keep existing alert opt-outs. Digests can now be disabled separately.
ALTER TABLE sebo.benutzer ADD COLUMN IF NOT EXISTS telegram_digest_aktiv boolean;
UPDATE sebo.benutzer SET telegram_digest_aktiv = telegram_notifications_aktiv
WHERE telegram_digest_aktiv IS NULL;
ALTER TABLE sebo.benutzer ALTER COLUMN telegram_digest_aktiv SET DEFAULT true;
ALTER TABLE sebo.benutzer ALTER COLUMN telegram_digest_aktiv SET NOT NULL;
