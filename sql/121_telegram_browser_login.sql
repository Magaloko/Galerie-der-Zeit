-- Additive provider extension. Do not edit or reapply migration 120.
-- No user/binding/token rows are changed; RLS and existing proofs preserved.
ALTER TABLE sebo.browser_login_proofs
  DROP CONSTRAINT IF EXISTS browser_login_proofs_provider_check;
ALTER TABLE sebo.browser_login_proofs
  ADD CONSTRAINT browser_login_proofs_provider_check
  CHECK (provider IN ('google','telegram'));
