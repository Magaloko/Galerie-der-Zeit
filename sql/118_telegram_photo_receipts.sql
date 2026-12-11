-- Durable Telegram intake. No bot token is stored. Apply before deploying intake code.
CREATE TABLE IF NOT EXISTS sebo.tg_photo_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bot_id text NOT NULL,
  chat_id bigint NOT NULL,
  group_key text NOT NULL,
  benutzer_id uuid NOT NULL REFERENCES sebo.benutzer(id),
  -- Keep the product ID as a tombstone if an admin deletes the draft.
  produkt_id uuid,
  caption_applied boolean NOT NULL DEFAULT false,
  erstellt_am timestamptz NOT NULL DEFAULT now(),
  UNIQUE (bot_id, chat_id, group_key)
);
CREATE TABLE IF NOT EXISTS sebo.tg_photo_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES sebo.tg_photo_groups(id),
  bot_id text NOT NULL,
  chat_id bigint NOT NULL,
  message_id bigint NOT NULL,
  file_id text NOT NULL,
  file_size integer,
  caption text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','done','failed')),
  error text,
  erstellt_am timestamptz NOT NULL DEFAULT now(),
  UNIQUE (bot_id, chat_id, message_id)
);
CREATE INDEX IF NOT EXISTS tg_photo_receipts_group_idx ON sebo.tg_photo_receipts(group_id);
CREATE INDEX IF NOT EXISTS tg_photo_groups_product_idx ON sebo.tg_photo_groups(produkt_id);
