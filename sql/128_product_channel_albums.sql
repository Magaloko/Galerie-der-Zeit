-- Keep every album message ID; ambiguous outbound sends require reconciliation.
ALTER TABLE sebo.telegram_product_posts
  ADD COLUMN IF NOT EXISTS media_messages JSONB NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(media_messages) = 'array'),
  ADD COLUMN IF NOT EXISTS media_sync_state TEXT NOT NULL DEFAULT 'idle'
    CHECK (media_sync_state IN ('idle', 'sending', 'uncertain'));

ALTER TABLE sebo.telegram_product_posts DROP CONSTRAINT IF EXISTS telegram_product_posts_content_kind_check;
ALTER TABLE sebo.telegram_product_posts ADD CONSTRAINT telegram_product_posts_content_kind_check
  CHECK (content_kind IN ('text', 'photo', 'album'));
