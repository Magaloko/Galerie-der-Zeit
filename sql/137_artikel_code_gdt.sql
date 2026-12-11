-- ---------------------------------------------------------------------------
-- Migration 137: Sequential article codes in format GDZ000001, GDZ000002, …
--
-- Configures sebo.artikel_code_seq and sebo.next_artikel_code() for the
-- 6-digit format GDZ000001, sets a column DEFAULT on sebo.produkte.artikel_code,
-- and backfills existing products without an artikel_code chronologically.
-- 100% idempotent.
-- ---------------------------------------------------------------------------

CREATE SEQUENCE IF NOT EXISTS sebo.artikel_code_seq
    START 1
    INCREMENT 1
    MINVALUE 1;

CREATE OR REPLACE FUNCTION sebo.next_artikel_code()
RETURNS VARCHAR(20)
LANGUAGE sql
VOLATILE
AS $$
  SELECT 'GDZ' || LPAD(nextval('sebo.artikel_code_seq')::text, 6, '0')
$$;

COMMENT ON FUNCTION sebo.next_artikel_code() IS
    'Returns the next sequential article code in format GDZ000001 (6-digit, unique via sequence).';

-- Set column default so every new entry (including drafts/imports)
-- automatically receives a unique GDZ code.
ALTER TABLE sebo.produkte
    ALTER COLUMN artikel_code SET DEFAULT sebo.next_artikel_code();

-- Idempotent backfill: align sequence to highest existing GDZ code
-- and assign codes chronologically to products where artikel_code IS NULL.
DO $$
DECLARE
  max_gdz INT;
  rec     RECORD;
BEGIN
  SELECT COALESCE(MAX((regexp_match(artikel_code, '^GDZ(\d+)$'))[1]::int), 0)
    INTO max_gdz
    FROM sebo.produkte
   WHERE artikel_code ~ '^GDZ\d+$';

  IF max_gdz = 0 THEN
    PERFORM setval('sebo.artikel_code_seq', 1, false);
  ELSE
    PERFORM setval('sebo.artikel_code_seq', max_gdz, true);
  END IF;

  FOR rec IN
    SELECT id
      FROM sebo.produkte
     WHERE artikel_code IS NULL
     ORDER BY erstellt_am ASC, id ASC
  LOOP
    UPDATE sebo.produkte
       SET artikel_code = sebo.next_artikel_code()
     WHERE id = rec.id
       AND artikel_code IS NULL;
  END LOOP;
END $$;
