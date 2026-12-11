-- Globale, providerübergreifende Eindeutigkeit externer Zahlungsreferenzen.
-- Claims werden nie gelöscht: eine einmal verwendete Providerreferenz darf auch
-- nach Cancel/Refund nicht für eine andere Order wiederverwendet werden.

CREATE TABLE IF NOT EXISTS sebo.global_payment_provider_reference_claims (
  provider_reference text PRIMARY KEY,
  order_id uuid,
  owner_key text NOT NULL,
  source text NOT NULL,
  erstellt_am timestamptz NOT NULL DEFAULT now(),
  aktualisiert_am timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT global_payment_provider_reference_claims_reference_not_blank
    CHECK (btrim(provider_reference) <> ''),
  CONSTRAINT global_payment_provider_reference_claims_owner_consistent CHECK (
    (order_id IS NOT NULL AND owner_key = 'order:' || order_id::text)
    OR (order_id IS NULL AND owner_key ~ '^(manual|telegram-session):[0-9a-f-]{36}$')
  )
);

-- Upgrade aus frühen Zwischenständen: Die erste Fassung kannte nur order_id
-- (NOT NULL) und noch keinen kanonischen owner_key.
ALTER TABLE sebo.global_payment_provider_reference_claims
  ADD COLUMN IF NOT EXISTS owner_key text;
ALTER TABLE sebo.global_payment_provider_reference_claims
  ALTER COLUMN order_id DROP NOT NULL;
UPDATE sebo.global_payment_provider_reference_claims
   SET owner_key = CASE
     WHEN order_id IS NOT NULL THEN 'order:' || order_id::text
     ELSE 'manual:' || gen_random_uuid()::text
   END
 WHERE owner_key IS NULL;
ALTER TABLE sebo.global_payment_provider_reference_claims
  ALTER COLUMN owner_key SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'sebo.global_payment_provider_reference_claims'::regclass
       AND conname = 'global_payment_provider_reference_claims_owner_consistent'
  ) THEN
    ALTER TABLE sebo.global_payment_provider_reference_claims
      ADD CONSTRAINT global_payment_provider_reference_claims_owner_consistent CHECK (
        (order_id IS NOT NULL AND owner_key = 'order:' || order_id::text)
        OR (order_id IS NULL AND owner_key ~ '^(manual|telegram-session):[0-9a-f-]{36}$')
      );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS sebo.payment_manual_reconciliations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL,
  customer_id uuid,
  telegram_chat_id bigint,
  telegram_payment_charge_id text NOT NULL,
  provider_payment_charge_id text NOT NULL,
  amount_minor integer NOT NULL,
  currency text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
  claim_status text NOT NULL DEFAULT 'claimed' CHECK (claim_status IN ('claimed', 'conflict')),
  claim_owner_key text,
  conflicting_owner_key text,
  conflicting_order_id uuid,
  erstellt_am timestamptz NOT NULL DEFAULT now(),
  aktualisiert_am timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payment_manual_reconciliations_event_key
    UNIQUE (telegram_payment_charge_id, provider_payment_charge_id, amount_minor, currency),
  CONSTRAINT payment_manual_reconciliations_claim_audit_consistent CHECK (
    (claim_status = 'claimed' AND claim_owner_key IS NOT NULL
      AND conflicting_owner_key IS NULL AND conflicting_order_id IS NULL)
    OR (claim_status = 'conflict' AND claim_owner_key IS NOT NULL
      AND conflicting_owner_key IS NOT NULL)
  )
);

ALTER TABLE sebo.payment_manual_reconciliations
  ADD COLUMN IF NOT EXISTS claim_status text NOT NULL DEFAULT 'claimed',
  ADD COLUMN IF NOT EXISTS claim_owner_key text,
  ADD COLUMN IF NOT EXISTS conflicting_owner_key text,
  ADD COLUMN IF NOT EXISTS conflicting_order_id uuid;
ALTER TABLE sebo.payment_manual_reconciliations
  DROP CONSTRAINT IF EXISTS payment_manual_reconciliations_provider_payment_charge_id_key,
  DROP CONSTRAINT IF EXISTS payment_manual_reconciliations_telegram_payment_charge_id_key;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'sebo.payment_manual_reconciliations'::regclass
       AND conname = 'payment_manual_reconciliations_event_key'
  ) THEN
    ALTER TABLE sebo.payment_manual_reconciliations
      ADD CONSTRAINT payment_manual_reconciliations_event_key
      UNIQUE (telegram_payment_charge_id, provider_payment_charge_id, amount_minor, currency);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'sebo.payment_manual_reconciliations'::regclass
       AND conname = 'payment_manual_reconciliations_claim_status_check'
  ) THEN
    ALTER TABLE sebo.payment_manual_reconciliations
      ADD CONSTRAINT payment_manual_reconciliations_claim_status_check
      CHECK (claim_status IN ('claimed', 'conflict'));
  END IF;
END $$;

-- Vor Constraints alle bereits vorhandenen Reconciliation-Ereignisse mit
-- stabilen Ownern global claimen. Fremde Claims bleiben unangetastet und
-- werden am Event explizit als Konflikt auditiert.
INSERT INTO sebo.global_payment_provider_reference_claims
  (provider_reference, order_id, owner_key, source)
SELECT pmr.provider_payment_charge_id, NULL, 'manual:' || pmr.id::text,
       'migration_112_manual_reconciliation_backfill'
  FROM sebo.payment_manual_reconciliations pmr
ON CONFLICT (provider_reference) DO NOTHING;

UPDATE sebo.payment_manual_reconciliations pmr
   SET claim_owner_key = 'manual:' || pmr.id::text,
       claim_status = CASE
         WHEN claim.owner_key = 'manual:' || pmr.id::text
          AND claim.order_id IS NULL THEN 'claimed'
         ELSE 'conflict'
       END,
       conflicting_owner_key = CASE
         WHEN claim.owner_key = 'manual:' || pmr.id::text
          AND claim.order_id IS NULL THEN NULL
         ELSE claim.owner_key
       END,
       conflicting_order_id = CASE
         WHEN claim.owner_key = 'manual:' || pmr.id::text
          AND claim.order_id IS NULL THEN NULL
         ELSE claim.order_id
       END,
       aktualisiert_am = now()
  FROM sebo.global_payment_provider_reference_claims claim
 WHERE claim.provider_reference = pmr.provider_payment_charge_id
   AND (
     pmr.claim_owner_key IS NULL
     OR pmr.claim_status NOT IN ('claimed', 'conflict')
     OR (pmr.claim_status = 'claimed' AND claim.owner_key <> pmr.claim_owner_key)
     OR (pmr.claim_status = 'conflict' AND pmr.conflicting_owner_key IS NULL)
   );

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'sebo.payment_manual_reconciliations'::regclass
       AND conname = 'payment_manual_reconciliations_claim_audit_consistent'
  ) THEN
    ALTER TABLE sebo.payment_manual_reconciliations
      ADD CONSTRAINT payment_manual_reconciliations_claim_audit_consistent CHECK (
        (claim_status = 'claimed' AND claim_owner_key IS NOT NULL
          AND conflicting_owner_key IS NULL AND conflicting_order_id IS NULL)
        OR (claim_status = 'conflict' AND claim_owner_key IS NOT NULL
          AND conflicting_owner_key IS NOT NULL)
      );
  END IF;
END $$;

-- Zuerst Konflikte innerhalb der Backfill-Quellen erkennen.
DO $$
DECLARE conflict_ref text;
BEGIN
  SELECT refs.provider_reference INTO conflict_ref
    FROM (
      SELECT stripe_payment_intent AS provider_reference, id AS order_id FROM sebo.orders
       WHERE stripe_payment_intent IS NOT NULL AND btrim(stripe_payment_intent) <> ''
      UNION ALL
      SELECT payment_reference, id FROM sebo.orders
       WHERE payment_reference IS NOT NULL AND btrim(payment_reference) <> ''
      UNION ALL
      SELECT provider_reference, order_id FROM sebo.payment_provider_records
       WHERE provider_reference IS NOT NULL AND btrim(provider_reference) <> ''
    ) refs
   GROUP BY refs.provider_reference
  HAVING count(DISTINCT refs.order_id) > 1
   LIMIT 1;
  IF conflict_ref IS NOT NULL THEN
    RAISE EXCEPTION 'Providerreferenz ist bereits mehreren Orders zugeordnet: %', conflict_ref
      USING ERRCODE = '23505';
  END IF;
END $$;

-- Ein vorbestehender manueller/fremder Claim darf beim Backfill nie zum stillen
-- no-op werden. Wiederanlauf mit demselben Order-Owner bleibt erlaubt.
DO $$
DECLARE conflict_ref text;
BEGIN
  SELECT incoming.provider_reference INTO conflict_ref
    FROM (
      SELECT provider_reference, min(order_id::text)::uuid AS order_id
        FROM (
          SELECT stripe_payment_intent AS provider_reference, id AS order_id FROM sebo.orders
           WHERE stripe_payment_intent IS NOT NULL AND btrim(stripe_payment_intent) <> ''
          UNION ALL
          SELECT payment_reference, id FROM sebo.orders
           WHERE payment_reference IS NOT NULL AND btrim(payment_reference) <> ''
          UNION ALL
          SELECT provider_reference, order_id FROM sebo.payment_provider_records
           WHERE provider_reference IS NOT NULL AND btrim(provider_reference) <> ''
        ) refs
       GROUP BY provider_reference
    ) incoming
    JOIN sebo.global_payment_provider_reference_claims existing
      ON existing.provider_reference = incoming.provider_reference
   WHERE existing.owner_key <> 'order:' || incoming.order_id::text
      OR existing.order_id IS DISTINCT FROM incoming.order_id
   LIMIT 1;
  IF conflict_ref IS NOT NULL THEN
    RAISE EXCEPTION 'Backfill-Providerreferenz besitzt bereits einen fremden globalen Claim: %', conflict_ref
      USING ERRCODE = '23505', CONSTRAINT = 'global_payment_provider_reference_claims_pkey';
  END IF;
END $$;

INSERT INTO sebo.global_payment_provider_reference_claims
  (provider_reference, order_id, owner_key, source)
SELECT provider_reference, min(order_id::text)::uuid,
       'order:' || min(order_id::text), 'migration_112_backfill'
  FROM (
    SELECT stripe_payment_intent AS provider_reference, id AS order_id FROM sebo.orders
     WHERE stripe_payment_intent IS NOT NULL AND btrim(stripe_payment_intent) <> ''
    UNION ALL
    SELECT payment_reference, id FROM sebo.orders
     WHERE payment_reference IS NOT NULL AND btrim(payment_reference) <> ''
    UNION ALL
    SELECT provider_reference, order_id FROM sebo.payment_provider_records
     WHERE provider_reference IS NOT NULL AND btrim(provider_reference) <> ''
  ) refs
 GROUP BY provider_reference
ON CONFLICT (provider_reference) DO UPDATE SET aktualisiert_am = now()
WHERE sebo.global_payment_provider_reference_claims.owner_key = EXCLUDED.owner_key
  AND sebo.global_payment_provider_reference_claims.order_id IS NOT DISTINCT FROM EXCLUDED.order_id;

CREATE OR REPLACE FUNCTION sebo.claim_payment_provider_reference(
  p_provider_reference text, p_order_id uuid, p_owner_key text, p_source text
) RETURNS void LANGUAGE plpgsql AS $$
DECLARE claimed_owner_key text;
BEGIN
  IF p_provider_reference IS NULL OR btrim(p_provider_reference) = '' THEN RETURN; END IF;
  IF (p_order_id IS NOT NULL AND p_owner_key <> 'order:' || p_order_id::text)
     OR (p_order_id IS NULL AND p_owner_key !~ '^(manual|telegram-session):[0-9a-f-]{36}$') THEN
    RAISE EXCEPTION 'Inkonsistenter Payment-Claim owner_key/order_id: % / %', p_owner_key, p_order_id
      USING ERRCODE = '23514', CONSTRAINT = 'global_payment_provider_reference_claims_owner_consistent';
  END IF;

  INSERT INTO sebo.global_payment_provider_reference_claims
    (provider_reference, order_id, owner_key, source)
  VALUES (p_provider_reference, p_order_id, p_owner_key, p_source)
  ON CONFLICT (provider_reference) DO UPDATE SET aktualisiert_am = now()
  WHERE sebo.global_payment_provider_reference_claims.owner_key = EXCLUDED.owner_key
    AND sebo.global_payment_provider_reference_claims.order_id IS NOT DISTINCT FROM EXCLUDED.order_id
  RETURNING owner_key INTO claimed_owner_key;
  IF claimed_owner_key IS NULL THEN
    RAISE EXCEPTION 'Providerreferenz % gehört bereits zu einem anderen Payment-Vorgang', p_provider_reference
      USING ERRCODE = '23505', CONSTRAINT = 'global_payment_provider_reference_claims_pkey';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION sebo.claim_order_payment_references_trigger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.stripe_payment_intent IS DISTINCT FROM OLD.stripe_payment_intent THEN
    PERFORM sebo.claim_payment_provider_reference(NEW.stripe_payment_intent, NEW.id, 'order:' || NEW.id::text, 'orders.stripe_payment_intent');
  END IF;
  IF NEW.payment_reference IS DISTINCT FROM OLD.payment_reference THEN
    PERFORM sebo.claim_payment_provider_reference(NEW.payment_reference, NEW.id, 'order:' || NEW.id::text, 'orders.payment_reference');
  END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION sebo.claim_order_payment_references_insert_trigger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM sebo.claim_payment_provider_reference(NEW.stripe_payment_intent, NEW.id, 'order:' || NEW.id::text, 'orders.stripe_payment_intent');
  PERFORM sebo.claim_payment_provider_reference(NEW.payment_reference, NEW.id, 'order:' || NEW.id::text, 'orders.payment_reference');
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_orders_claim_payment_references_insert ON sebo.orders;
CREATE TRIGGER trg_orders_claim_payment_references_insert AFTER INSERT ON sebo.orders
FOR EACH ROW EXECUTE FUNCTION sebo.claim_order_payment_references_insert_trigger();
DROP TRIGGER IF EXISTS trg_orders_claim_payment_references_update ON sebo.orders;
CREATE TRIGGER trg_orders_claim_payment_references_update AFTER UPDATE OF stripe_payment_intent, payment_reference ON sebo.orders
FOR EACH ROW EXECUTE FUNCTION sebo.claim_order_payment_references_trigger();

CREATE OR REPLACE FUNCTION sebo.claim_provider_record_reference_trigger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM sebo.claim_payment_provider_reference(NEW.provider_reference, NEW.order_id, 'order:' || NEW.order_id::text, 'payment_provider_records.provider_reference');
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_payment_provider_records_claim_reference ON sebo.payment_provider_records;
CREATE TRIGGER trg_payment_provider_records_claim_reference
AFTER INSERT OR UPDATE OF provider_reference, order_id ON sebo.payment_provider_records
FOR EACH ROW EXECUTE FUNCTION sebo.claim_provider_record_reference_trigger();
