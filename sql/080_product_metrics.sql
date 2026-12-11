-- ---------------------------------------------------------------------------
-- Migration 080: Product Metrics (BorzSport-style views + product inquiries)
-- ---------------------------------------------------------------------------
-- Native GalerieDuTemps port of the BorzSport admin metrics concept:
-- product views, tracked products, open product inquiries.

CREATE TABLE IF NOT EXISTS sebo.product_views (
    id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    produkt_id     UUID        NOT NULL REFERENCES sebo.produkte(id) ON DELETE CASCADE,
    session_hash   TEXT,
    source         VARCHAR(30) NOT NULL DEFAULT 'website'
                   CHECK (source IN ('website','telegram','instagram','whatsapp','admin','other')),
    referrer       TEXT,
    user_agent     TEXT,
    ip_hash        TEXT,
    viewed_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_product_views_product_time
    ON sebo.product_views(produkt_id, viewed_at DESC);
CREATE INDEX IF NOT EXISTS idx_product_views_time
    ON sebo.product_views(viewed_at DESC);
CREATE INDEX IF NOT EXISTS idx_product_views_session
    ON sebo.product_views(session_hash, viewed_at DESC)
    WHERE session_hash IS NOT NULL;

COMMENT ON TABLE sebo.product_views IS
    'BorzSport-style product view tracking. Stores hashed/session-level metadata only; no raw IP.';
COMMENT ON COLUMN sebo.product_views.session_hash IS
    'Anonymous daily/session fingerprint used for de-duplication. Not a customer identity.';
COMMENT ON COLUMN sebo.product_views.ip_hash IS
    'Optional hashed IP only; never store raw IP here.';

-- Fast idempotent-ish write helper: prevents duplicate hits for same product+session
-- within a short rolling window while still allowing repeated later interest.
CREATE OR REPLACE FUNCTION sebo.fn_log_product_view(
    p_produkt_id UUID,
    p_session_hash TEXT DEFAULT NULL,
    p_source VARCHAR DEFAULT 'website',
    p_referrer TEXT DEFAULT NULL,
    p_user_agent TEXT DEFAULT NULL,
    p_ip_hash TEXT DEFAULT NULL
) RETURNS BOOLEAN
LANGUAGE plpgsql
AS $$
BEGIN
  IF p_session_hash IS NOT NULL AND EXISTS (
    SELECT 1
      FROM sebo.product_views
     WHERE produkt_id = p_produkt_id
       AND session_hash = p_session_hash
       AND viewed_at > now() - interval '30 minutes'
     LIMIT 1
  ) THEN
    RETURN FALSE;
  END IF;

  INSERT INTO sebo.product_views (
    produkt_id, session_hash, source, referrer, user_agent, ip_hash
  ) VALUES (
    p_produkt_id,
    NULLIF(p_session_hash, ''),
    COALESCE(NULLIF(p_source, ''), 'website'),
    NULLIF(p_referrer, ''),
    LEFT(NULLIF(p_user_agent, ''), 500),
    NULLIF(p_ip_hash, '')
  );

  RETURN TRUE;
END $$;
