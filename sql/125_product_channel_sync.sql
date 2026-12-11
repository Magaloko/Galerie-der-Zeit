-- Keep channel failures visible across editor reloads; catalog remains canonical.
ALTER TABLE sebo.produkte
  ADD COLUMN IF NOT EXISTS kanal_sync_fehler TEXT,
  ADD COLUMN IF NOT EXISTS kanal_sync_am TIMESTAMPTZ;
