-- Original payload is only known for new posts; never guess legacy captions.
ALTER TABLE sebo.telegram_product_posts
  ADD COLUMN IF NOT EXISTS original_content TEXT,
  ADD COLUMN IF NOT EXISTS content_kind TEXT CHECK (content_kind IN ('text', 'photo')),
  ADD COLUMN IF NOT EXISTS sold_marked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS sold_marked_by UUID REFERENCES sebo.benutzer(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS sold_last_attempt_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS sold_last_error TEXT;
