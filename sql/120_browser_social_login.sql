-- Galerie du Temps only. Server-only, no provider tokens stored.
CREATE TABLE IF NOT EXISTS sebo.browser_login_proofs (
  token_hash TEXT PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('google')),
  subject TEXT NOT NULL,
  email TEXT,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '5 minutes'),
  attempts INTEGER NOT NULL DEFAULT 0,
  consumed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS browser_login_proofs_expiry ON sebo.browser_login_proofs(expires_at);
ALTER TABLE sebo.browser_login_proofs ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS sebo.google_browser_identities (
  subject TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('admin','customer')),
  customer_id UUID REFERENCES sebo.customers(id) ON DELETE CASCADE,
  admin_id UUID REFERENCES sebo.benutzer(id) ON DELETE CASCADE,
  linked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(subject, account_type),
  UNIQUE(customer_id), UNIQUE(admin_id),
  CHECK ((account_type='customer' AND customer_id IS NOT NULL AND admin_id IS NULL)
      OR (account_type='admin' AND admin_id IS NOT NULL AND customer_id IS NULL))
);
ALTER TABLE sebo.google_browser_identities ENABLE ROW LEVEL SECURITY;
