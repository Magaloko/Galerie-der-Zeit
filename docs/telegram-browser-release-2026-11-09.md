# Telegram browser login release · 2026-11-09

## Authorization and target

Owner explicitly requested that Codex perform the remaining publication after the owner saved the BotFather OIDC client in Coolify and redeployed. This supersedes the earlier branch-publication-only boundary. A real Telegram browser login has **not** yet been performed by the owner; the earlier acceptance statement referred to an existing Telegram app session.

- Repository: `Magaloko/GalerieDuTemps`; reviewed implementation: `619f9e1`.
- Coolify Gallery application: ID13, UUID `ifw5pynmog6mou09fo57wsk6`, domain `https://galerie.apps.dadakaev.tech`, source `main` / `HEAD`.
- Pre-release running container: `3312c60c2d6a`, image commit `afd6758f6f68f76231ccbbf3f2d67e5598ea8fea`, healthy. This is the rollback image.
- Read-only server verification: both Telegram credentials and both Google credentials are present in the running Gallery environment. Coolify's production Telegram records are runtime=true, buildtime=false, preview=false. Values were not printed. Matching preview records also exist; no environment changes made by Codex.
- `RUN_MIGRATIONS_ON_BOOT=true`. Production ledger includes migration120 with checksum `034239c14104054a269d252b3b2c4c1d1caa6e5e7501b83b48aaaf788017b506`; migration121 is not applied. Current proof constraint allows Google only. Proof RLS remains enabled.

## Release sequence

1. Preserve a private server-side Gallery database backup and verify restore before triggering the release.
2. Open a regular PR against main with the reviewed implementation and current release/acceptance documentation; require build, full tests and migration checks.
3. Merge only after successful checks. Coolify follows main and applies the sole new migration121 transactionally on boot.
4. Verify the exact deployed revision, healthy state, migration121 checksum/constraint, retained RLS and Google/password/recovery paths, and the public Telegram provider/authorization redirect.
5. Owner completes the real Telegram browser confirmation in a fresh private browser window. Do not describe provider registration or an authorization redirect as completed account login.

## Rollback

Keep the current healthy image until the new version is verified. Roll back to image commit `afd6758f6f68f76231ccbbf3f2d67e5598ea8fea` if activation fails. Migration121 only extends a constraint and preserves all proof/account/binding rows and RLS; the previous Google-only application remains compatible with that additive schema. Do not delete accounts/proofs or reverse historical migration120.

## Completed release and verification

- PR28: https://github.com/Magaloko/GalerieDuTemps/pull/28, merged at 17:58:03 UTC. Main and deployed image revision: `339364796a272ac61672fd60f10d6f67859b854e`. The merge tree is byte-identical to the verified PR head `4972c313717d73d9d5e8326aa7deaf30e74f9ef8`; only ancestry differs.
- All three PR checks passed. Build: https://github.com/Magaloko/GalerieDuTemps/actions/runs/42668194366 . Full tests/coverage and migrations: https://github.com/Magaloko/GalerieDuTemps/actions/runs/42668194489 . Both normal and coverage runs passed **1046/1046 tests in148 files with no skipped tests**. The migration/schema check also passed. This supersedes the earlier split local test acceptance for release purposes.
- Private server backup: `/root/backups/galeriedutemps/telegram-20261109T1744/sebo.dump`, SHA256 `fca2aa66067d29a569bc2e6c456c94331d93457ef8b76ce2034b68b1103e2640`. Archive fully restored into disposable PostgreSQL17, after supplying the real schema prerequisites `extensions.citext`, `extensions.gen_random_bytes` via pgcrypto, and the backed-up `auth.role()` definition. Restored product/customer/order tables and proof RLS verified. The test container and temporary credential export were removed. No backup contents were printed or copied off the server.
- Retained rollback tag: `rollback/galeriedutemps:telegram-before-20261109`, image ID `sha256:5beaaa488fddea8e1238fdc8558aa95082330fa1d88c203d76fa213a571db4b2`.
- Coolify deployment4069, UUID `3h8xuirlmxyrtvyygj0vl4t3`, finished18:04:04UTC. Container `f76ac47c5b89` is healthy with the exact main image revision above. Old container is no longer running. Application remains `running:healthy`.
- Migration121 file and production ledger SHA256 both equal `6570930f678ec8a15ac90faf58bbd93321be6f22908ac8f4ddb80c1060cd9750`. Migration120 checksum unchanged; proof constraint includes Google and Telegram and proof-table RLS remains enabled.
- Required Google/Telegram/session/database/URL runtime values and persistent mount source/destination pairs matched the pre-release snapshot exactly. Only equality results were printed; the temporary private comparison snapshot was deleted after successful verification.
- Public `/api/auth/providers` now lists `google`, `telegram`, `social-complete`, `credentials`. Admin/customer login, both recovery-request pages and health respond HTTP200; both login CSS files respond200.
- Google and Telegram authorization starts succeed with the correct callback, S256 PKCE, state and nonce. Telegram client ID matches the owner's BotFather client and scope is exactly `openid profile`. External authorization redirects were not followed by the HTTP smoke test; no real user session was claimed.
- Real Chrome browser verification at390px: Telegram and Google buttons are visible on both `/login` and `/kunde/anmelden`, password inputs remain present, no horizontal overflow or page errors. Screenshots and sanitized verification helpers/readback are stored in the outer workspace under `output/telegram-release-20261109/`.

## Remaining owner acceptance

Owner still needs to complete the real Telegram consent/callback and existing-account selection in a fresh private browser window. Existing-account and privilege protections are covered by passing regression tests; provider registration, a visible button and a successful authorization start do not themselves prove an owner login. Google/password/recovery were reported working by the owner before release; no password reset or email was sent by Codex during deployment.
