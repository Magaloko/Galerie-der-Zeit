-- Reuse the existing CRM tasks: one task per interest, never a second inbox.
CREATE TABLE IF NOT EXISTS sebo.vip_product_image_transfers (
  preview_image_id UUID NOT NULL REFERENCES sebo.vip_preview_images(id) ON DELETE CASCADE,
  produkt_id UUID NOT NULL REFERENCES sebo.produkte(id) ON DELETE CASCADE,
  product_image_id UUID NOT NULL REFERENCES sebo.produktbilder(id) ON DELETE CASCADE,
  PRIMARY KEY (preview_image_id, produkt_id)
);
ALTER TABLE sebo.vip_product_image_transfers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vip_product_image_transfers_service_only ON sebo.vip_product_image_transfers;
CREATE POLICY vip_product_image_transfers_service_only ON sebo.vip_product_image_transfers
  FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

CREATE TABLE IF NOT EXISTS sebo.telegram_product_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  produkt_id UUID NOT NULL REFERENCES sebo.produkte(id) ON DELETE RESTRICT,
  chat_id TEXT NOT NULL,
  message_id BIGINT,
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'sent', 'uncertain', 'removed')),
  posted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (produkt_id, chat_id)
);
ALTER TABLE sebo.telegram_product_posts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS telegram_product_posts_service_only ON sebo.telegram_product_posts;
CREATE POLICY telegram_product_posts_service_only ON sebo.telegram_product_posts
  FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

ALTER TABLE sebo.tasks ADD COLUMN IF NOT EXISTS vip_interest_id UUID
  REFERENCES sebo.vip_interests(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_tasks_vip_interest ON sebo.tasks(vip_interest_id)
  WHERE vip_interest_id IS NOT NULL;

ALTER TABLE sebo.vip_previews ADD COLUMN IF NOT EXISTS produkt_id UUID
  REFERENCES sebo.produkte(id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_vip_preview_product ON sebo.vip_previews(produkt_id)
  WHERE produkt_id IS NOT NULL;

CREATE OR REPLACE FUNCTION sebo.vip_interest_task_sync() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.withdrawn_at IS NULL THEN
    INSERT INTO sebo.tasks(titel, customer_id, erstellt_von, zugewiesen_an, vip_interest_id, faellig_am)
    SELECT left('VIP: ' || p.title, 200), NEW.customer_id, p.erstellt_von,
      CASE WHEN b.aktiv AND b.rolle IN ('admin','superadmin') THEN b.id END,
      NEW.id, now() + interval '1 day'
    FROM sebo.vip_previews p LEFT JOIN sebo.benutzer b ON b.id = p.erstellt_von
    WHERE p.id = NEW.preview_id
    ON CONFLICT (vip_interest_id) WHERE vip_interest_id IS NOT NULL DO NOTHING;
    IF TG_OP = 'UPDATE' THEN
      IF OLD.withdrawn_at IS NOT NULL THEN
        UPDATE sebo.tasks SET status = 'offen', erledigt_am = NULL,
          faellig_am = now() + interval '1 day' WHERE vip_interest_id = NEW.id;
      END IF;
    END IF;
  ELSE
    UPDATE sebo.tasks SET status = 'abgebrochen', erledigt_am = NULL
      WHERE vip_interest_id = NEW.id AND status IN ('offen', 'in_arbeit');
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_vip_interest_task ON sebo.vip_interests;
CREATE TRIGGER trg_vip_interest_task AFTER INSERT OR UPDATE OF withdrawn_at
  ON sebo.vip_interests FOR EACH ROW EXECUTE FUNCTION sebo.vip_interest_task_sync();

-- Backfill only existing active interests; already assigned tasks stay unchanged.
INSERT INTO sebo.tasks(titel, customer_id, erstellt_von, zugewiesen_an, vip_interest_id, faellig_am)
SELECT left('VIP: ' || p.title, 200), i.customer_id, p.erstellt_von,
  CASE WHEN b.aktiv AND b.rolle IN ('admin','superadmin') THEN b.id END,
  i.id, now() + interval '1 day'
FROM sebo.vip_interests i JOIN sebo.vip_previews p ON p.id = i.preview_id
LEFT JOIN sebo.benutzer b ON b.id = p.erstellt_von
WHERE i.withdrawn_at IS NULL
ON CONFLICT (vip_interest_id) WHERE vip_interest_id IS NOT NULL DO NOTHING;
