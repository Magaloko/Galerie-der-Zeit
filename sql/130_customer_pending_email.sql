-- A Telegram user may propose an email, but cannot own that login identity
-- until its mailbox owner redeems the existing confirmation token.
ALTER TABLE sebo.customers ADD COLUMN IF NOT EXISTS email_pending CITEXT;
ALTER TABLE sebo.customers ADD COLUMN IF NOT EXISTS telegram_link_expires_at TIMESTAMPTZ;
ALTER TABLE sebo.customers ADD COLUMN IF NOT EXISTS auth_version INTEGER NOT NULL DEFAULT 0;
