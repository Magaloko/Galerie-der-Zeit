-- ---------------------------------------------------------------------------
-- Migration 101: Medusa-style Case Communication Channels
-- ---------------------------------------------------------------------------
-- Adds controlled outbound communication records for support cases.
-- No automatic customer communication is triggered by this migration.

CREATE TABLE IF NOT EXISTS sebo.support_case_messages (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id             UUID NOT NULL REFERENCES sebo.support_cases(id) ON DELETE CASCADE,
    channel             VARCHAR(24) NOT NULL DEFAULT 'internal'
                        CHECK (channel IN ('email','telegram','whatsapp','phone','internal')),
    direction           VARCHAR(16) NOT NULL DEFAULT 'outbound'
                        CHECK (direction IN ('outbound','inbound')),
    status              VARCHAR(24) NOT NULL DEFAULT 'draft'
                        CHECK (status IN ('draft','queued','sent','failed','cancelled')),
    subject             TEXT,
    body                TEXT NOT NULL,
    recipient_customer_id UUID REFERENCES sebo.customers(id) ON DELETE SET NULL,
    recipient_email     TEXT,
    recipient_telegram_chat_id BIGINT,
    provider            VARCHAR(80),
    provider_message_id TEXT,
    provider_response   JSONB NOT NULL DEFAULT '{}',
    error_message       TEXT,
    sent_at             TIMESTAMPTZ,
    sent_by             UUID,
    created_by          UUID,
    metadata            JSONB NOT NULL DEFAULT '{}',
    erstellt_am         TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_support_case_messages_case
  ON sebo.support_case_messages(case_id, erstellt_am DESC);
CREATE INDEX IF NOT EXISTS idx_support_case_messages_status
  ON sebo.support_case_messages(status, channel, aktualisiert_am DESC);
CREATE INDEX IF NOT EXISTS idx_support_case_messages_recipient
  ON sebo.support_case_messages(recipient_customer_id, recipient_email, recipient_telegram_chat_id);
