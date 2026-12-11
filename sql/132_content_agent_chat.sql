-- Private per-admin conversation state; no customer messages are stored here.
CREATE TABLE IF NOT EXISTS sebo.content_agent_sessions (
  admin_id uuid PRIMARY KEY REFERENCES sebo.benutzer(id) ON DELETE CASCADE,
  active boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sebo.content_agent_messages (
  id bigserial PRIMARY KEY,
  admin_id uuid NOT NULL REFERENCES sebo.benutzer(id) ON DELETE CASCADE,
  telegram_message_id bigint,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (admin_id, telegram_message_id)
);
CREATE INDEX IF NOT EXISTS content_agent_messages_history_idx
  ON sebo.content_agent_messages (admin_id, id DESC);
