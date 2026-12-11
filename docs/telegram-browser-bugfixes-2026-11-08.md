# Telegram browser login: local bugfix verification · 2026-11-08

> Released9November with main/image `339364796a272ac61672fd60f10d6f67859b854e`. Fresh PR CI passed1046/1046 tests without skips in both normal and coverage runs; production migration, provider registration and visible admin/customer Telegram buttons verified. See [the release report](telegram-browser-release-2026-11-09.md). The local test details below remain historical evidence; personal Telegram acceptance is still pending.

Branch: `feat/telegram-browser-codex-handoff-20261108`; starting revision: `f4648d3`.
User requested local bugfixes. No production configuration, migration, deployment or main merge performed.

## Fixes

- Password management loads the authenticated customer by immutable session ID, not nullable or stale email. Existing-password verification is retained. Passwordless accounts receive an explanation and cannot create a password through this change action. The server page passes only `hasPassword` to the client form, never the stored hash.
- `SocialLoginUser.email` and the internal account row now reflect nullable Telegram customer emails. `Customer.email` was already nullable at the starting revision.
- Telegram's pinned token endpoint uses Auth.js `customFetch` to verify ID-token signatures against the fixed Telegram JWKS URL using `jose`, allowing RS256 only and checking issuer, audience and required time/identity claims. The original response remains available to Auth.js for PKCE/state/nonce and other protocol checks. Provider errors remain provider errors; invalid tokens or unavailable keys fail closed. Google configuration is unchanged.
- Inbox page props no longer default to an optional whole argument, correcting the recorded Webpack `PageProps` failure. Tests pass the props object explicitly.
- Windows snapshot tests use the Git Bash supplied with Git for Windows and normalize CRLF before their unchanged content assertions. Scoped `.gitattributes` rules preserve LF for that shell script and the required pre-push guard in fresh checkouts; hook logic is unchanged and Bash syntax validation passed.

## Verification

- Targeted tests: 42 passed across password action/page, token verification, real Auth.js code-flow, real PostgreSQL social login and snapshot tests.
- Real Auth.js simulation includes CSRF, provider discovery, S256 PKCE exchange, valid signed token, forged token, incorrect nonce and incorrect state. The successful provider callback creates only the existing browser proof, not a direct account session. This is not a real Telegram IdP acceptance test.
- Real PostgreSQL regression exercises an existing confirmed Telegram binding without email, first without a password and then with one. It verifies the password change and preservation of NULL email.
- TypeScript and changed-file lint passed.
- Independent source/dependency review found no remaining correctness/security issue after nullable-email type corrections. A follow-up snapshot portability finding is addressed by the tracked LF rule. Reviewer did not execute application tests or builds.

### Full suite and production build

- Full existing command `npm test -- --hookTimeout=120000 --testTimeout=30000 --reporter=json --outputFile=.tests-full-db.json` against a fresh PostgreSQL 16 container: **1040 passed, 0 failed assertions, 6 pending/skipped; 148 files; exit 1**. One file (`db-telegram-photo-intake.test.ts`) failed at suite level before its six tests ran. The JSON reporter records no further error message; do not infer a proven root cause from this report.
- Unchanged photo-intake suite rerun alone against another fresh PostgreSQL: **6 passed, 0 skipped, exit 0**, 19.04 seconds including runner overhead. Its explicit 60-second setup timeout and test assertions were unchanged. Thus all **1046 distinct tests passed across the full run plus isolated recheck**; this is not a claim that the single full run exited successfully.
- Both test containers used loopback-only random ports/passwords and were removed in `finally`. Crash-durability settings (`fsync`, `synchronous_commit`, `full_page_writes`) were disabled only for these throwaway containers. No shared/production database settings changed.
- Final regular `npm run build` (Turbopack), process-local `NODE_OPTIONS=--max-old-space-size=4096`: **exit 0**, compilation 3.9 minutes, TypeScript 3.2 minutes, all 92 static pages generated. The build ran without a production database URL and logged the existing theme/module fallback warnings; inherited filesystem tracing warnings remain. The historical font replacement failure did not reproduce.
- An earlier Webpack attempt exhausted the default approximately 2 GB Node heap; a concurrent retry was stopped to reduce memory pressure. A completed final Webpack build is not claimed. The regular production build and TypeScript checks above passed with the inbox props correction.
- Detailed local logs and the full Vitest JSON are preserved outside the repository in the outer workspace's `output/telegram-browser-bugfixes-20261108-f4648d3/` directory.

## Remaining release boundary

Owner clarification, 2026-11-09: Google, password and recovery are reported working. **Telegram browser sign-in has not been tested**; the owner was referring to an existing Telegram app session and subsequently confirmed that the website button is absent. This supersedes the earlier 12:08 UTC report and must not be treated as real Telegram IdP acceptance.

Contemporaneous read-only check: GitHub main remains `afd6758f6f68f76231ccbbf3f2d67e5598ea8fea`, feature branch remains `619f9e1d5acbe028bc64b5c5f2ad807e6cf573fe`. The public production `/api/auth/providers` lists Google, social-complete and credentials, with no Telegram provider. Clarify the tested URL/revision before treating the report as acceptance of this feature's real Telegram IdP flow. No production change performed.
