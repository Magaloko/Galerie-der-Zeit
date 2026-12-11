-- 108_refund_idempotency_constraints.sql
-- P0: Refund-Operationen und externe Provider-Referenzen DB-seitig eindeutig machen.

ALTER TABLE sebo.refund_records
  ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(180);

UPDATE sebo.refund_records
SET idempotency_key = 'legacy:' || id::text
WHERE idempotency_key IS NULL OR btrim(idempotency_key) = '';

ALTER TABLE sebo.refund_records
  ALTER COLUMN idempotency_key SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_refund_records_return_operation
  ON sebo.refund_records(return_request_id, idempotency_key);

CREATE UNIQUE INDEX IF NOT EXISTS uq_refund_records_provider_reference
  ON sebo.refund_records(lower(btrim(provider)), btrim(provider_reference))
  WHERE provider_reference IS NOT NULL AND btrim(provider_reference) <> '';
