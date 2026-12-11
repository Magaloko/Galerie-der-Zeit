-- Durable, private channel intake. No product defaults, no automatic publication.
CREATE TABLE sebo.telegram_channel_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id INTEGER NOT NULL REFERENCES sebo.kanal_konten(id) ON DELETE RESTRICT,
  chat_id TEXT NOT NULL CHECK (chat_id ~ '^-100[0-9]+$'),
  group_key TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  produkt_id UUID UNIQUE REFERENCES sebo.produkte(id) ON DELETE RESTRICT,
  reviewed_revision INTEGER,
  reviewed_by UUID REFERENCES sebo.benutzer(id) ON DELETE RESTRICT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(account_id, chat_id, group_key)
);
CREATE TABLE sebo.telegram_channel_messages (
  draft_id UUID NOT NULL REFERENCES sebo.telegram_channel_drafts(id) ON DELETE CASCADE,
  account_id INTEGER NOT NULL REFERENCES sebo.kanal_konten(id) ON DELETE RESTRICT,
  chat_id TEXT NOT NULL,
  message_id BIGINT NOT NULL CHECK (message_id > 0),
  source_version BIGINT NOT NULL,
  update_id BIGINT NOT NULL,
  caption TEXT,
  file_id TEXT,
  file_unique_id TEXT,
  PRIMARY KEY(account_id, chat_id, message_id)
);
CREATE INDEX telegram_channel_messages_draft ON sebo.telegram_channel_messages(draft_id, message_id);
ALTER TABLE sebo.telegram_channel_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE sebo.telegram_channel_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY telegram_channel_drafts_service_only ON sebo.telegram_channel_drafts
  FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');
CREATE POLICY telegram_channel_messages_service_only ON sebo.telegram_channel_messages
  FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');
