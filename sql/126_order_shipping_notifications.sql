-- Shipping events are snapshots; delivery is a separate durable, claimable job.
ALTER TABLE sebo.orders ADD COLUMN IF NOT EXISTS tracking_carrier TEXT;

CREATE TABLE IF NOT EXISTS sebo.order_shipping_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES sebo.orders(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('shipped', 'tracking_updated')),
  old_data JSONB NOT NULL,
  new_data JSONB NOT NULL,
  actor_id TEXT,
  actor_email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (id, order_id)
);
CREATE INDEX IF NOT EXISTS idx_order_shipping_events_order
  ON sebo.order_shipping_events(order_id, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS sebo.order_shipping_notifications (
  event_id UUID PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES sebo.orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','sending','sent','failed','uncertain','unavailable','superseded')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  telegram_message_id BIGINT,
  telegram_chat_id BIGINT,
  claim_token UUID,
  claimed_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  last_error TEXT,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (event_id, order_id) REFERENCES sebo.order_shipping_events(id, order_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_order_shipping_notifications_sending_order
  ON sebo.order_shipping_notifications(order_id) WHERE status = 'sending';
CREATE INDEX IF NOT EXISTS idx_order_shipping_notifications_pending
  ON sebo.order_shipping_notifications(next_attempt_at, created_at)
  WHERE status IN ('pending', 'failed');

ALTER TABLE sebo.order_shipping_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE sebo.order_shipping_notifications ENABLE ROW LEVEL SECURITY;
