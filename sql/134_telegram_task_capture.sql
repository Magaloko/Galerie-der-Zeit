-- ---------------------------------------------------------------------------
-- 134 · Telegram-Aufgabenerfassung
--
-- Der Admin-Bot und die Admin-Mini-App sollen Aufgaben anlegen und pflegen
-- können. Grundlage bleibt die bestehende CRM-Tabelle sebo.tasks.
--
-- Rein additiv:
--   * quelle            — Herkunft der Aufgabe (bestehende Zeilen: 'crm')
--   * telegram_chat_id  — Chat, aus dem die Aufgabe kam (optional)
--   * partieller Index  — offene Aufgaben nach Fälligkeit
-- Es werden keine Spalten geändert oder entfernt.
-- ---------------------------------------------------------------------------

ALTER TABLE sebo.tasks ADD COLUMN IF NOT EXISTS quelle VARCHAR(20) NOT NULL DEFAULT 'crm';
ALTER TABLE sebo.tasks ADD COLUMN IF NOT EXISTS telegram_chat_id BIGINT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'sebo.tasks'::regclass
       AND conname  = 'tasks_quelle_check'
  ) THEN
    ALTER TABLE sebo.tasks
      ADD CONSTRAINT tasks_quelle_check CHECK (quelle IN ('crm', 'telegram', 'mini-app'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_tasks_open_due
  ON sebo.tasks (faellig_am, erstellt_am)
  WHERE status IN ('offen', 'in_arbeit');

COMMENT ON COLUMN sebo.tasks.quelle IS
  'Herkunft der Aufgabe: crm (Kundenkarte), telegram (Admin-Bot), mini-app (Admin-Mini-App)';
COMMENT ON COLUMN sebo.tasks.telegram_chat_id IS
  'Telegram-Chat, aus dem die Aufgabe erfasst wurde (nur bei quelle = telegram)';