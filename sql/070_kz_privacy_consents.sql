-- KZ-Datenschutz: revisionsfaehiger Einwilligungsnachweis gemaess Art. 8/25.

-- CI-/Self-Hosted-Postgres hat kein Supabase-auth-Schema. Idempotenter Stub.
CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.role()
RETURNS TEXT AS $$
BEGIN
  RETURN current_setting('role', true);
END;
$$ LANGUAGE plpgsql IMMUTABLE;

CREATE TABLE IF NOT EXISTS sebo.privacy_consents (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  decision_id           UUID NOT NULL UNIQUE,
  dedupe_key            TEXT NOT NULL,
  subject_type          VARCHAR(40) NOT NULL,
  subject_id            UUID,
  subject_name          TEXT,
  subject_email         TEXT,
  evidence_id           UUID,
  purpose               VARCHAR(80) NOT NULL,
  policy_version        VARCHAR(20) NOT NULL,
  consent_text_hash     CHAR(64) NOT NULL,
  data_categories       TEXT[] NOT NULL DEFAULT '{}',
  third_parties         TEXT[] NOT NULL DEFAULT '{}',
  cross_border          BOOLEAN NOT NULL DEFAULT false,
  transfer_destinations TEXT[] NOT NULL DEFAULT '{}',
  source                VARCHAR(80) NOT NULL,
  granted               BOOLEAN NOT NULL DEFAULT true,
  granted_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_confirmed_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  withdrawn_at          TIMESTAMPTZ,
  expires_at            TIMESTAMPTZ,
  ip_hash               CHAR(64),
  user_agent_hash       CHAR(64),
  metadata              JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_privacy_consents_subject
  ON sebo.privacy_consents(subject_type, subject_id, subject_email);
CREATE INDEX IF NOT EXISTS idx_privacy_consents_dedupe
  ON sebo.privacy_consents(dedupe_key, granted_at DESC);
CREATE INDEX IF NOT EXISTS idx_privacy_consents_purpose
  ON sebo.privacy_consents(purpose, granted, policy_version);

COMMENT ON TABLE sebo.privacy_consents IS
  'Versionierte Einwilligungsnachweise gemaess KZ-Gesetz ueber personenbezogene Daten, Art. 8 und 25.';

-- Einwilligungsnachweise enthalten personenbezogene bzw. pseudonyme Daten und
-- sind nie öffentlich lesbar. Die App verbindet als Tabellen-Owner und umgeht
-- RLS; direkter API-Zugriff ist ausschließlich für service_role zulässig.
ALTER TABLE sebo.privacy_consents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS privacy_consents_service_only ON sebo.privacy_consents;
CREATE POLICY privacy_consents_service_only ON sebo.privacy_consents
  FOR ALL
  USING      (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');
