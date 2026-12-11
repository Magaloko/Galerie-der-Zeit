-- ────────────────────────────────────────────────────────────────────────────
-- 113_vip_previews.sql
-- Interne, vor dem Ankauf kuratierte VIP-Vorauswahl.
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS sebo.vip_previews (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_url             TEXT NOT NULL UNIQUE,
  source_platform        TEXT NOT NULL
    CHECK (source_platform IN ('vinted', 'willhaben', 'instagram', 'sonst')),
  sourcing_candidate_id  UUID REFERENCES sebo.sourcing_candidates(id) ON DELETE SET NULL,
  interne_notiz          TEXT,
  title                  VARCHAR(200) NOT NULL,
  description            TEXT NOT NULL DEFAULT '',
  vip_price_amount       NUMERIC(12,2) CHECK (vip_price_amount > 0),
  vip_price_currency     VARCHAR(3)
    CHECK (vip_price_currency IN ('KZT', 'EUR', 'USD', 'RUB')),
  image_rights_confirmed BOOLEAN NOT NULL DEFAULT false,
  status                 TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'visible', 'withdrawn')),
  erstellt_von           UUID REFERENCES sebo.benutzer(id) ON DELETE SET NULL,
  freigegeben_von        UUID REFERENCES sebo.benutzer(id) ON DELETE SET NULL,
  freigegeben_am         TIMESTAMPTZ,
  zurueckgezogen_am      TIMESTAMPTZ,
  erstellt_am            TIMESTAMPTZ NOT NULL DEFAULT now(),
  aktualisiert_am        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT vip_previews_price_pair CHECK (
    (vip_price_amount IS NULL) = (vip_price_currency IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_vip_previews_status
  ON sebo.vip_previews(status, erstellt_am DESC);
CREATE INDEX IF NOT EXISTS idx_vip_previews_sourcing_candidate
  ON sebo.vip_previews(sourcing_candidate_id)
  WHERE sourcing_candidate_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_vip_previews_updated ON sebo.vip_previews;
CREATE TRIGGER trg_vip_previews_updated
  BEFORE UPDATE ON sebo.vip_previews
  FOR EACH ROW EXECUTE FUNCTION sebo.update_aktualisiert_am();

CREATE TABLE IF NOT EXISTS sebo.vip_preview_images (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  preview_id  UUID NOT NULL REFERENCES sebo.vip_previews(id) ON DELETE CASCADE,
  object_key  TEXT NOT NULL UNIQUE,
  sort_order  INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  mime_type   VARCHAR(100) NOT NULL,
  byte_size   INTEGER NOT NULL CHECK (byte_size > 0),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vip_preview_images_preview_sort
  ON sebo.vip_preview_images(preview_id, sort_order, created_at);

CREATE TABLE IF NOT EXISTS sebo.vip_memberships (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL UNIQUE REFERENCES sebo.customers(id) ON DELETE CASCADE,
  granted_by  UUID REFERENCES sebo.benutzer(id) ON DELETE SET NULL,
  granted_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_by  UUID REFERENCES sebo.benutzer(id) ON DELETE SET NULL,
  revoked_at  TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_vip_memberships_active
  ON sebo.vip_memberships(customer_id)
  WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS sebo.vip_interests (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  preview_id    UUID NOT NULL REFERENCES sebo.vip_previews(id) ON DELETE CASCADE,
  customer_id   UUID NOT NULL REFERENCES sebo.customers(id) ON DELETE CASCADE,
  interested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  withdrawn_at  TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_vip_interests_pair
  ON sebo.vip_interests(preview_id, customer_id);
CREATE INDEX IF NOT EXISTS idx_vip_interests_preview_active
  ON sebo.vip_interests(preview_id, interested_at DESC)
  WHERE withdrawn_at IS NULL;

ALTER TABLE sebo.vip_previews ENABLE ROW LEVEL SECURITY;
ALTER TABLE sebo.vip_preview_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE sebo.vip_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE sebo.vip_interests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS vip_previews_service_only ON sebo.vip_previews;
CREATE POLICY vip_previews_service_only ON sebo.vip_previews
  FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS vip_preview_images_service_only ON sebo.vip_preview_images;
CREATE POLICY vip_preview_images_service_only ON sebo.vip_preview_images
  FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS vip_memberships_service_only ON sebo.vip_memberships;
CREATE POLICY vip_memberships_service_only ON sebo.vip_memberships
  FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS vip_interests_service_only ON sebo.vip_interests;
CREATE POLICY vip_interests_service_only ON sebo.vip_interests
  FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');
