# Codex handoff: Telegram browser login (2026-11-08)

> Local continuation: see [the bugfix report](telegram-browser-bugfixes-2026-11-08.md) for P2/P3 fixes, current review and verification. Statements below describe the original handoff revision and its gates.

## Scope and safety boundary
This document supersedes the publication/access/test status in the earlier local plan and verification report, which remain historical evidence. Full existing source changes are preserved in `/root/GalerieDuTemps-telegram-local`; the old canonical dirty checkout was not touched. Branch: `feat/telegram-browser-codex-handoff-20261108`, repository `Magaloko/GalerieDuTemps`.

**Branch publication only is authorized. No production deployment, restart, migration, main push/merge or parallel publishing.** Migration 121 has been exercised only against disposable PostgreSQL. No credentials belong in this branch. Independent source/dependency review is complete; see `telegram-browser-independent-review-2026-11-08.md`. Open P2/P3 findings and build/IdP gates mean this is not release-ready or release approval.

## Baseline / remote safety
- Source HEAD before handoff: `bddf880`; actual GitHub `main` and production image: `afd6758f6f68f76231ccbbf3f2d67e5598ea8fea`.
- Read-only SSH fetch verified these commits have identical tracked trees (`git diff HEAD FETCH_HEAD` empty); main adds the recovery merge commit. This branch preserves original ancestry and all working-tree changes; no reset/rebase was used.
- Existing repository-specific SSH key authenticates read and push-dry-run for this repository. The active `gh` account still returns 404; that is not a repository-access blocker through the verified SSH route. Never copy the key or token into Codex prompts/docs.
- Read-only Coolify DB query confirmed Gallery UUID `ifw5pynmog6mou09fo57wsk6` tracks **main**, commit **HEAD**, GitHub App source. The new branch is different. No PR was opened; no production mutation was performed.
- Branch/commit publication must be verified through `git ls-remote` and the exact commit SHA, not inferred from a successful commit command.

## Implementation included
- Auth.js Telegram OIDC registration gated on both server-only `AUTH_TELEGRAM_ID` / `AUTH_TELEGRAM_SECRET`.
- TLS-backed authorization-code flow, PKCE/state/nonce, `openid profile`, Basic client authentication and ID-token algorithm/issuer/audience/claim validation; no UserInfo request. Independent cryptographic JWKS signature verification is not demonstrated by the installed callback path (P3 review finding).
- Strict positive safe numeric verified profile `id` maps only to existing confirmed bot bindings in the chosen admin/customer account class. No opaque-sub/email/name matching, automatic linking/merging/account creation or privilege grant.
- Single-use expiring browser proof, transactional consumption, attempt bound and existing admin TOTP/role/activity checks retained. Google and password/recovery entry points preserved; Google primary / Telegram optional UI.
- Additive `sql/121_telegram_browser_login.sql` extends the proof provider constraint only. Historical migration 120 unchanged.
- Existing targeted auth/recovery verification reported 37 passed tests across 10 files, no skips; the new full run below includes those tests and all DB tests.

## Full DB verification: completed
Command (fresh local PostgreSQL 16 container created and removed by the existing wrapper):

```sh
timeout 900 npm run test:db -- --hookTimeout=120000 --testTimeout=30000 \
  --reporter=json --outputFile=/root/.hermes/cache/scratch/gdt-handoff/full-db.json
```

Result: **1018 passed / 1018 total, 0 failed, 0 skipped/pending, 0 todo; 145 test files; exit 0**. Vitest JSON reports 296 nested suites; that is not the file count. Actual test report elapsed time: 267472 ms (rounded). Exact per-test results and timestamps are committed at `docs/verification/telegram-browser-20261108/full-db.vitest.json`; runner log beside it.

### Timeout diagnosis / bounded mitigation
Read-only `pg_stat_activity` on the explicitly labelled disposable container showed an active migration waiting on **IO / DataFileImmediateSync**, with **no blocking PIDs**. This run was not a schema-lock deadlock. Repeated complete migration-chain replay per test file incurs expensive durable fsync on this host. Earlier runs used shorter hook limits and timed out; their partial results are not acceptance evidence.

For this disposable container only, while the run was in progress, the following settings were changed using `ALTER SYSTEM SET`, then `SELECT pg_reload_conf()`: `fsync=off`, `synchronous_commit=off`, `full_page_writes=off`. These intentionally remove crash durability and are **never appropriate for production**. Together with the bounded 120-second hook / 30-second test / 900-second process limits the full suite completed. No shared/production PostgreSQL settings or data were touched. Cleanup removed the test container. For repeat runs, configure these parameters only at startup of a fresh throwaway PostgreSQL, e.g. append `-c fsync=off -c synchronous_commit=off -c full_page_writes=off` after the `postgres:16-alpine` image in a private copy of the existing wrapper; retain loopback-only port mapping, random password, cleanup trap and TEST_DATABASE_URL safeguards. Do not weaken test assertions or skip tests to make the suite finish.

## Other current gates
- `npx tsc --noEmit`: exit 0 before the build attempts.
- ESLint across all 12 changed TypeScript/TSX source/test files: exit 0.
- `git diff --check`: passed.
- Fresh default `npm run build`: **failed**, Turbopack internal Google JetBrains Mono font replacement/import-map errors (`next/font/google queries have exactly one entry`), plus inherited multiple-lockfile/NFT-root warnings. Full log committed; no fabricated build pass.
- Alternate `npm run build -- --webpack`: compilation succeeded, then **failed** Next generated page-prop type validation for unchanged `src/app/(telegram)/tg/admin/inbox/page.tsx`: optional whole props argument does not satisfy PageProps. Full log committed. This is outside the Telegram-browser diff and is an explicit unresolved release gate; no unrelated page patch bundled. The older successful build report is historical, not current acceptance.
- Independent review: **complete, with open P2/P3 findings**; see `telegram-browser-independent-review-2026-11-08.md`. P2: nullable Telegram customer email crashes password management. P3: installed callback does not invoke separate application-level signature validation; TLS-backed code-flow validation must not be described as proven JWKS signature verification. Reviewer ran no tests or real IdP roundtrip. No critical/high takeover, privilege or replay issue identified; this is not release approval.

## Provider readiness / owner actions
See `docs/telegram-oidc-configuration-handoff.md` for current read-only configuration evidence, exact official BotFather mini-app navigation and secure transfer. No existing OIDC pair was found in the scoped Gallery configuration. Provider credentials are distinct from the Bot API token. Live Google/password recovery continue on the existing image; Telegram is **not activated**, and a real user OIDC callback/sign-in has **not** been completed.

Owner must inspect `@BotFather` mini app → existing `galeriediutemps_bot` → Login Widget; preserve existing Allowed URLs and ensure origin `https://galerie.apps.dadakaev.tech` and exact redirect `https://galerie.apps.dadakaev.tech/api/auth/callback/telegram`. Privately provide/store existing Client ID/Secret as runtime-only non-public variables, not in Git/chat/arguments. RS256, `openid profile`; no phone/bot-write scope. Do not save configuration through a path that queues deployment. Configuration save and production activation are separate approvals.

## Codex continuation checklist
1. Read this handoff, local verification history, baseline manifest and provider configuration handoff; verify current remote branch commit before modifying it.
2. Read the completed independent review. Local Codex must address open P2 using immutable session customer ID, explicit passwordless/no-email handling and nullable typing (never fake email), with regression tests; assess P3 explicit JWKS verification needs. No source fixes are included in this documentation-only handoff. Rerun affected and full isolated-DB tests after behavior changes.
3. Diagnose current build failures separately against the identical remote baseline; do not claim the full release/build gate passed based on historical logs or plain tsc alone.
4. Obtain actual owner-managed OIDC pair safely and validate provider protocol with disposable identities. Verify known confirmed binding, rejected unknown/revoked/unconfirmed binding, role-correct repeat login, TOTP, invalid/expired/replayed callback/proof and Google/recovery regression.
5. Keep changes on an untracked-by-Coolify branch. A future production release requires separate explicit authorization, current remote/image comparison, migration planning/backup and real post-release readback. No production release is authorized now.
