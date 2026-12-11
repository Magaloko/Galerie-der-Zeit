-- ---------------------------------------------------------------------------
-- Migration 090: Medusa-style Exchange / Claims UX
-- ---------------------------------------------------------------------------
-- Adds operational lifecycle fields to the Phase-4 exchange/claim foundation.
-- Provider actions remain manual/provider-neutral and auditable.

ALTER TABLE sebo.exchange_requests
  ADD COLUMN IF NOT EXISTS requested_replacement TEXT,
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS shipped_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS tracking_nummer TEXT,
  ADD COLUMN IF NOT EXISTS tracking_url TEXT;

ALTER TABLE sebo.claim_requests
  ADD COLUMN IF NOT EXISTS resolution TEXT,
  ADD COLUMN IF NOT EXISTS compensation_cents INTEGER NOT NULL DEFAULT 0 CHECK (compensation_cents >= 0),
  ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_exchange_requests_lifecycle
  ON sebo.exchange_requests(order_id, status, erstellt_am DESC);

CREATE INDEX IF NOT EXISTS idx_claim_requests_lifecycle
  ON sebo.claim_requests(order_id, status, erstellt_am DESC);
