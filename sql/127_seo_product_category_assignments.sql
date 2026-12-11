-- Owner-approved assignments for six existing public products.
-- Do not activate the legacy category or change product publication/stock/sync state.
-- Fresh databases have none of these UUIDs and require no corresponding categories.
DO $seo_assignments$
DECLARE
  item RECORD;
  target_id INTEGER;
  source_id INTEGER;
BEGIN
  -- Match category administration's lock order and keep target slugs/status stable.
  LOCK TABLE sebo.kategorien IN SHARE ROW EXCLUSIVE MODE;

  FOR item IN
    SELECT p.id, p.kategorie_id, mapping.target_slug
      FROM sebo.produkte p
      JOIN (VALUES
        ('004aa1c1-fdbf-4e74-8892-5cc9be6998aa'::uuid, 'edelschmuck'),
        ('082bf7a4-ed22-478b-86c4-0fe38dc9ece6'::uuid, 'edelschmuck'),
        ('9a2abef4-de14-4f91-b656-cf571ae09989'::uuid, 'edelschmuck'),
        ('5fbeefd3-aa4b-4cac-9c51-bf35f962d774'::uuid, 'edelschmuck'),
        ('d9516a24-84c0-43ea-a28d-21016bf6543c'::uuid, 'edelschmuck'),
        ('a4c2abc3-39b2-4599-9e94-66cc78d24f17'::uuid, 'uhren')
      ) AS mapping(product_id, target_slug) ON mapping.product_id = p.id
      ORDER BY p.id
      FOR UPDATE OF p
  LOOP
    SELECT id INTO target_id
      FROM sebo.kategorien
      WHERE slug = item.target_slug AND aktiv = true;
    IF target_id IS NULL THEN
      RAISE EXCEPTION 'SEO category assignment: active target % missing for product %', item.target_slug, item.id;
    END IF;

    -- A repeat deployment must not rewrite an already-correct product/timestamp.
    IF item.kategorie_id = target_id THEN
      CONTINUE;
    END IF;

    SELECT id INTO source_id
      FROM sebo.kategorien
      WHERE slug = 'schmuck' AND aktiv = false;
    IF source_id IS NULL OR item.kategorie_id IS DISTINCT FROM source_id THEN
      RAISE EXCEPTION 'SEO category assignment: product % no longer belongs to inactive source schmuck (current category %)', item.id, item.kategorie_id;
    END IF;

    UPDATE sebo.produkte SET kategorie_id = target_id WHERE id = item.id;
  END LOOP;
END;
$seo_assignments$;
