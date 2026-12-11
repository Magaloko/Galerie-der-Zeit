-- 110_checkout_order_idempotency.sql
-- Atomare Checkout-Idempotenz pro Subject-Key und fail-closed Währungen.

ALTER TABLE sebo.orders
  ADD COLUMN IF NOT EXISTS checkout_idempotency_key VARCHAR(180),
  ADD COLUMN IF NOT EXISTS checkout_request_hash CHAR(64);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'sebo.orders'::regclass
      AND conname = 'chk_orders_checkout_idempotency_pair'
  ) THEN
    ALTER TABLE sebo.orders
      ADD CONSTRAINT chk_orders_checkout_idempotency_pair CHECK (
        (checkout_idempotency_key IS NULL AND checkout_request_hash IS NULL)
        OR
        (
          checkout_idempotency_key IS NOT NULL
          AND checkout_request_hash IS NOT NULL
          AND checkout_idempotency_key ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
          AND checkout_request_hash ~ '^[0-9a-f]{64}$'
        )
      );
  END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_checkout_idempotency_key
  ON sebo.orders (checkout_idempotency_key)
  WHERE checkout_idempotency_key IS NOT NULL;

COMMENT ON COLUMN sebo.orders.checkout_idempotency_key IS
  'Vom Client stabil wiederverwendeter UUID-v4-Key; global eindeutig, da Capability subject-gebunden signiert ist.';
COMMENT ON COLUMN sebo.orders.checkout_request_hash IS
  'SHA-256 des kanonischen Checkout-Requests; gleicher Key mit anderem Request wird abgewiesen.';

-- Checkout-Währungen fail-closed absichern. Bestehende inkonsistente Daten werden
-- bewusst nicht umgeschrieben; die Migration stoppt mit einer klaren Exception.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM sebo.produkte WHERE waehrung NOT IN ('KZT','EUR','USD','RUB')) THEN
    RAISE EXCEPTION 'Ungültige Checkout-Währung in sebo.produkte';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'sebo.produkte'::regclass
      AND conname = 'chk_produkte_checkout_waehrung'
  ) THEN
    ALTER TABLE sebo.produkte
      ADD CONSTRAINT chk_produkte_checkout_waehrung
      CHECK (waehrung IN ('KZT','EUR','USD','RUB'));
  END IF;

  IF to_regclass('sebo.product_variants') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM sebo.product_variants
      WHERE waehrung IS NOT NULL AND waehrung NOT IN ('KZT','EUR','USD','RUB')
    ) THEN
      RAISE EXCEPTION 'Ungültige Checkout-Währung in sebo.product_variants';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = 'sebo.product_variants'::regclass
        AND conname = 'chk_product_variants_checkout_waehrung'
    ) THEN
      ALTER TABLE sebo.product_variants
        ADD CONSTRAINT chk_product_variants_checkout_waehrung
        CHECK (waehrung IS NULL OR waehrung IN ('KZT','EUR','USD','RUB'));
    END IF;
  END IF;

  IF EXISTS (SELECT 1 FROM sebo.orders WHERE waehrung NOT IN ('KZT','EUR','USD','RUB')) THEN
    RAISE EXCEPTION 'Ungültige Checkout-Währung in sebo.orders';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'sebo.orders'::regclass
      AND conname = 'chk_orders_checkout_waehrung'
  ) THEN
    ALTER TABLE sebo.orders
      ADD CONSTRAINT chk_orders_checkout_waehrung
      CHECK (waehrung IN ('KZT','EUR','USD','RUB'));
  END IF;
END
$$;

-- Provider-Istwerte mit Mismatch dürfen nicht als erfolgreicher Paid-Charge
-- gezählt werden. Expliziter Status bleibt auditierbar und idempotent migrierbar.
ALTER TABLE sebo.payment_provider_records
  DROP CONSTRAINT IF EXISTS payment_provider_records_status_check;

ALTER TABLE sebo.payment_provider_records
  ADD CONSTRAINT payment_provider_records_status_check
  CHECK (status IN (
    'unpaid','pending','partial','paid','succeeded','failed',
    'refunded','cancelled','recorded','reconciliation'
  ));

-- Globale Zuordnung einer Providerreferenz zu exakt einer Order. Mehrere
-- Event-Records derselben Order dürfen dieselbe Referenz weiterverwenden.
CREATE TABLE IF NOT EXISTS sebo.payment_provider_reference_claims (
  provider           VARCHAR(80) NOT NULL,
  provider_reference TEXT NOT NULL,
  order_id           UUID NOT NULL REFERENCES sebo.orders(id) ON DELETE CASCADE,
  erstellt_am        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, provider_reference)
);

CREATE INDEX IF NOT EXISTS idx_payment_provider_reference_claims_order
  ON sebo.payment_provider_reference_claims(order_id);

DO $$
BEGIN
  IF EXISTS (
    SELECT provider_reference
      FROM (
        SELECT id AS order_id, payment_meta->>'kaspi_payment_id' AS provider_reference
          FROM sebo.orders
         WHERE payment_method = 'kaspi'
           AND NULLIF(payment_meta->>'kaspi_payment_id', '') IS NOT NULL
        UNION ALL
        SELECT order_id, provider_reference
          FROM sebo.payment_provider_records
         WHERE provider = 'kaspi'
           AND NULLIF(provider_reference, '') IS NOT NULL
      ) existing_refs
     GROUP BY provider_reference
    HAVING count(DISTINCT order_id) > 1
  ) THEN
    RAISE EXCEPTION 'Kaspi-Providerreferenz ist bereits mehreren Orders zugeordnet';
  END IF;
END
$$;

INSERT INTO sebo.payment_provider_reference_claims
  (provider, provider_reference, order_id)
SELECT 'kaspi', provider_reference, min(order_id::text)::uuid
  FROM (
    SELECT id AS order_id, payment_meta->>'kaspi_payment_id' AS provider_reference
      FROM sebo.orders
     WHERE payment_method = 'kaspi'
       AND NULLIF(payment_meta->>'kaspi_payment_id', '') IS NOT NULL
    UNION ALL
    SELECT order_id, provider_reference
      FROM sebo.payment_provider_records
     WHERE provider = 'kaspi'
       AND NULLIF(provider_reference, '') IS NOT NULL
  ) existing_refs
 GROUP BY provider_reference
ON CONFLICT (provider, provider_reference) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM (
        SELECT id AS order_id, payment_meta->>'kaspi_payment_id' AS provider_reference
          FROM sebo.orders
         WHERE payment_method = 'kaspi'
           AND NULLIF(payment_meta->>'kaspi_payment_id', '') IS NOT NULL
        UNION ALL
        SELECT order_id, provider_reference
          FROM sebo.payment_provider_records
         WHERE provider = 'kaspi'
           AND NULLIF(provider_reference, '') IS NOT NULL
      ) existing_refs
      JOIN sebo.payment_provider_reference_claims claims
        ON claims.provider = 'kaspi'
       AND claims.provider_reference = existing_refs.provider_reference
     WHERE claims.order_id <> existing_refs.order_id
  ) THEN
    RAISE EXCEPTION 'Kaspi-Providerreferenz kollidiert mit bestehendem globalen Claim';
  END IF;
END
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM sebo.payment_provider_reference_claims claims
      JOIN sebo.orders o ON o.id = claims.order_id
      JOIN sebo.payment_provider_records p
        ON p.order_id = claims.order_id
       AND p.idempotency_key = 'kaspi:create'
     WHERE claims.provider = 'kaspi'
       AND (
         p.provider <> 'kaspi'
         OR (p.provider_reference IS NOT NULL AND p.provider_reference <> claims.provider_reference)
         OR (
           NULLIF(p.metadata->>'payment_url', '') IS NOT NULL
           AND NULLIF(o.payment_meta->>'kaspi_payment_url', '') IS NOT NULL
           AND p.metadata->>'payment_url' <> o.payment_meta->>'kaspi_payment_url'
         )
       )
  ) THEN
    RAISE EXCEPTION 'Bestehender kaspi:create-Record kollidiert mit Kaspi-Bestandsclaim';
  END IF;
END
$$;

INSERT INTO sebo.payment_provider_records
  (order_id, provider, payment_method, event_type, direction, status,
   amount_cents, waehrung, provider_reference, idempotency_key, metadata)
SELECT o.id, 'kaspi', 'kaspi', 'provider_create', 'charge', 'succeeded',
       o.total_cents, o.waehrung, claims.provider_reference, 'kaspi:create',
       jsonb_strip_nulls(jsonb_build_object(
         'state', 'succeeded',
         'kaspi_order_id', claims.provider_reference,
         'payment_url', NULLIF(o.payment_meta->>'kaspi_payment_url', ''),
         'backfilled_by_migration_110', true
       ))
  FROM sebo.payment_provider_reference_claims claims
  JOIN sebo.orders o ON o.id = claims.order_id
 WHERE claims.provider = 'kaspi'
ON CONFLICT (order_id, idempotency_key) DO UPDATE
  SET provider = 'kaspi',
      payment_method = 'kaspi',
      status = 'succeeded',
      provider_reference = EXCLUDED.provider_reference,
      metadata = sebo.payment_provider_records.metadata || EXCLUDED.metadata,
      aktualisiert_am = now();

ALTER TABLE sebo.webhook_events
  ADD COLUMN IF NOT EXISTS lease_token UUID,
  ADD COLUMN IF NOT EXISTS lease_expires_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_webhook_events_lease
  ON sebo.webhook_events (status, lease_expires_at)
  WHERE status = 'processing';

CREATE TABLE IF NOT EXISTS sebo.order_paid_effects (
  order_id        UUID NOT NULL REFERENCES sebo.orders(id) ON DELETE CASCADE,
  effect_type     VARCHAR(40) NOT NULL CHECK (effect_type IN (
    'coupon', 'loyalty_redeem', 'loyalty_credit', 'notification', 'email'
  )),
  status          VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending', 'processing', 'completed', 'failed'
  )),
  lease_token     UUID,
  lease_expires_at TIMESTAMPTZ,
  attempts        INTEGER NOT NULL DEFAULT 0,
  last_error      TEXT,
  completed_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (order_id, effect_type)
);

CREATE INDEX IF NOT EXISTS idx_order_paid_effects_retry
  ON sebo.order_paid_effects (status, lease_expires_at, updated_at)
  WHERE status <> 'completed';

ALTER TABLE sebo.order_paid_effects
  DROP CONSTRAINT IF EXISTS order_paid_effects_effect_type_check;
ALTER TABLE sebo.order_paid_effects
  ADD CONSTRAINT order_paid_effects_effect_type_check
  CHECK (effect_type IN ('coupon','loyalty_redeem','loyalty_credit','notification','email'));
