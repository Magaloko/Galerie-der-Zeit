-- sql/078_audit_log.sql
-- Audit-Log erweitern: Es existiert bereits eine sebo.audit_log Tabelle aus
-- einer früheren Migration (Spalten: action, actor_email, entity, alt_wert,
-- neu_wert, erstellt_am). Wir ergänzen die neuen Felder idempotent, damit
-- das neue TypeScript-Modell passt. Alte Daten bleiben erhalten.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'sebo' AND table_name = 'audit_log' AND column_name = 'actor_type'
  ) THEN
    ALTER TABLE sebo.audit_log ADD COLUMN actor_type VARCHAR(40) NOT NULL DEFAULT 'system';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'sebo' AND table_name = 'audit_log' AND column_name = 'actor_id'
  ) THEN
    ALTER TABLE sebo.audit_log ADD COLUMN actor_id TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'sebo' AND table_name = 'audit_log' AND column_name = 'resource_type'
  ) THEN
    ALTER TABLE sebo.audit_log ADD COLUMN resource_type VARCHAR(40);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'sebo' AND table_name = 'audit_log' AND column_name = 'resource_id'
  ) THEN
    ALTER TABLE sebo.audit_log ADD COLUMN resource_id TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'sebo' AND table_name = 'audit_log' AND column_name = 'severity'
  ) THEN
    ALTER TABLE sebo.audit_log ADD COLUMN severity VARCHAR(20) NOT NULL DEFAULT 'info';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'sebo' AND table_name = 'audit_log' AND column_name = 'ip_hash'
  ) THEN
    ALTER TABLE sebo.audit_log ADD COLUMN ip_hash TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'sebo' AND table_name = 'audit_log' AND column_name = 'user_agent_hash'
  ) THEN
    ALTER TABLE sebo.audit_log ADD COLUMN user_agent_hash TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'sebo' AND table_name = 'audit_log' AND column_name = 'metadata'
  ) THEN
    ALTER TABLE sebo.audit_log ADD COLUMN metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
  END IF;
END $$;

-- Sicherstellen, dass actor_type irgendwann ohne Default neue Einträge validiert.
ALTER TABLE sebo.audit_log ALTER COLUMN actor_type DROP DEFAULT;

-- Indizes für schnelle Abfragen.
CREATE INDEX IF NOT EXISTS idx_audit_log_actor
  ON sebo.audit_log(actor_type, actor_id, erstellt_am DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_resource
  ON sebo.audit_log(resource_type, resource_id, erstellt_am DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_action
  ON sebo.audit_log(action, erstellt_am DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_created
  ON sebo.audit_log(erstellt_am DESC);

COMMENT ON TABLE sebo.audit_log IS
  'Revisionssichere Audit-Logs für Zugriffe auf sensitive Daten (KZ Datenschutz).';

-- App schreibt als Owner; RLS optional nur aktivieren wenn nicht schon.
ALTER TABLE sebo.audit_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS audit_log_service_only ON sebo.audit_log;
CREATE POLICY audit_log_service_only ON sebo.audit_log
  FOR ALL
  USING      (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');
