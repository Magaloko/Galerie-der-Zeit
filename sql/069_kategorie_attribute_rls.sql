-- ────────────────────────────────────────────────────────────────────────────
-- 069_kategorie_attribute_rls.sql
-- RLS für sebo.kategorie_attribute (Audit-Backlog P-Fix).
--
-- Spiegelt das heros-Muster (065): öffentlich lesbar (die Attribut-Definitionen
-- erscheinen ohnehin in der Shop-Charakteristik), Schreiben nur service_role.
-- Die App verbindet als Tabellen-Owner/postgres und UMGEHT RLS (wie bei heros) →
-- kein App-Bruch; der Schutz greift gegen anon-/REST-Zugriff aufs sebo-Schema.
--
-- Idempotent: ENABLE ist no-op wenn schon an; Policies via DROP IF EXISTS + CREATE.
-- ────────────────────────────────────────────────────────────────────────────

-- CI-/Self-Hosted-Postgres hat kein Supabase-auth-Schema. Idempotenter Stub.
CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.role()
RETURNS TEXT AS $$
BEGIN
  RETURN current_setting('role', true);
END;
$$ LANGUAGE plpgsql IMMUTABLE;

ALTER TABLE sebo.kategorie_attribute ENABLE ROW LEVEL SECURITY;

-- Öffentlich lesbar (Attribut-Defs sind nicht sensibel, werden im Shop angezeigt)
DROP POLICY IF EXISTS kategorie_attribute_public_read ON sebo.kategorie_attribute;
CREATE POLICY kategorie_attribute_public_read ON sebo.kategorie_attribute
  FOR SELECT USING (true);

-- Schreiben nur Service-Role (Server Actions laufen server-seitig)
DROP POLICY IF EXISTS kategorie_attribute_service_write ON sebo.kategorie_attribute;
CREATE POLICY kategorie_attribute_service_write ON sebo.kategorie_attribute
  FOR ALL
  USING      (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');
