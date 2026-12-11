# Customer security release — 2026-11-19

User authorized continuation/installation with “W weiter”. Audited application commit: 8d56c0e7; previous production image: c22eeda928b8bdf5ed5ca5ebc9bd55020911c655. This release excludes the separate customs work in PR49.

Before release, the private sebo backup was restored into disposable PostgreSQL17 and counts matched:108 products,3 customers,4 orders. Archive checksum, business-row baseline, migration ledger and private container configuration are stored on the server at `/root/backups/galeriedutemps/customer-security-release-20261119` (restricted permissions). Rollback image: `rollback/galeriedutemps:before-customer-security-20261119`. Disposable restore container removed.

Only new SQL: `130_customer_pending_email.sql`, adding pending-email, expiring Telegram-link and authentication-version fields. Historical migrations must not be forced or rewritten. Apply before application switch; old application tolerates these additive columns. On application rollback retain the additive columns and ledger entry.

Pre-release proof:1494/1494 tests with real isolated PostgreSQL; TypeScript, changed-file lint and production build passed; production dependency audit0 known vulnerabilities. Eleven browser scenarios passed. See [audit](customer-launch-audit-2026-11-19.md) and committed verification evidence.

PR50 merged at17:02:27UTC as09b5347f2f2dde03ba90ffef93b81a9212027022, with identical file tree to the reviewed branch. PR CI: Build44570449932 passed; Test44570449781 passed,1494/1494 tests in216 files both normally and with coverage; migration apply/schema-check passed. Reported coverage:100% statements/lines/functions,97.29% branches in configured coverage scope.

Migration130 applied transactionally before merge. SHA256:6ce5ea83f4dca7fe596b06b70f2ff211f356b379d204e119e0171a8a5f35a1da. Historical ledger unchanged; existing business data unchanged. No historical SQL or migration hash was rewritten.

Coolify deployment4215 finished17:07:41UTC. Exact image09b5347f2f2dde03ba90ffef93b81a9212027022; container2fcbe0962cdd healthy. Post-deployment readback confirmed migration hash, all108 product business digests, all3 customer digests (excluding new columns), lead/message/order IDs, critical environment variables and persistent mounts match the baseline.

Eleven live HTTP checks passed: DB health; catalog; profile; logged-out claim page; guest identity; malformed auth400; forged auth/registration/email-link401; cross-site wishlist mutation403; private photo404. Telegram Bot API getMe succeeded, menu points to the live /tg, webhook configured with0 pending updates and no last error; Brevo and Telegram OIDC configuration present. No test account or real email/message/payment created.

Main Build44572799429 and migration job passed. First automatic main Test44572799469:1468 passed/26 skipped because unchanged `db-telegram-checkout-session.test.ts:129` beforeAll exceeded Vitest's10s default while running `setupTestSchema()` (not a failed checkout assertion). The coverage step immediately reran the same source and passed all1494 tests in216 files. PR ordinary+coverage and the independent pre-release full run also passed. Failed main job rerun without modifying application or relaxing timeouts: attempt2 passed1494/1494 tests twice in216 files,0 skipped/failures, coverage completed17:23:39UTC, migration/schema check also passed. Main CI is green. Final documentation commit uses [skip ci]; application source remains identical to the running09b5347f image.

Native Telegram client and real confirmation-mail receipt remain manual acceptance checks. Confirm from a customer Telegram account: open bot menu; create cabinet from profile; save a product and reopen; add a controlled email and redeem the delivered link while logged out; verify the same cabinet/favorites. Use an existing verified mailbox only for the explicit account-claim flow. The audit used isolated test identities and a missing-provider error case, not a fabricated customer identity against production.
