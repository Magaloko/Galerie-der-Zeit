-- Private customer reference photos. No anonymous/authenticated RLS policies.
CREATE TABLE IF NOT EXISTS sebo.lead_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES sebo.leads(id) ON DELETE CASCADE,
  content_type TEXT NOT NULL DEFAULT 'image/webp' CHECK (content_type = 'image/webp'),
  image_data BYTEA NOT NULL CHECK (octet_length(image_data) BETWEEN 1 AND 2097152),
  erstellt_am TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lead_photos_lead_idx ON sebo.lead_photos(lead_id);
ALTER TABLE sebo.lead_photos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sebo.lead_photos FROM PUBLIC;
