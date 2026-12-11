-- Reject hierarchy cycles on every write, including batch administration.
CREATE OR REPLACE FUNCTION sebo.kategorie_hierarchie_pruefen()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    WITH RECURSIVE ancestors AS (
      SELECT p.id, p.eltern_id FROM sebo.kategorien child
      JOIN sebo.kategorien p ON p.id = child.eltern_id WHERE child.id = NEW.id
      UNION
      SELECT k.id, k.eltern_id FROM sebo.kategorien k JOIN ancestors a ON k.id = a.eltern_id
    ) SELECT 1 FROM ancestors WHERE id = NEW.id
  ) THEN
    RAISE EXCEPTION 'Kategorie-Zyklus ist nicht erlaubt' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_kategorie_hierarchie ON sebo.kategorien;
CREATE CONSTRAINT TRIGGER trg_kategorie_hierarchie AFTER INSERT OR UPDATE ON sebo.kategorien
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION sebo.kategorie_hierarchie_pruefen();
