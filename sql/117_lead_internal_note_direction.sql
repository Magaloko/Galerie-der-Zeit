-- The existing CHECK permits 'interne_notiz' (13 chars), but VARCHAR(10)
-- prevented every internal note insert. Preserve values and the CHECK.
ALTER TABLE sebo.lead_messages ALTER COLUMN richtung TYPE VARCHAR(20);
