# GalerieDuTemps development consolidation

User request: integrate the developments from the existing GalerieDuTemps working copies into one current, verified state.

## Constraints

- Identity: `Magaloko/GalerieDuTemps`, package `galeriedutemps`.
- Base: freshly fetched `origin/main` at `7048774deaab06b84dd0cc7c9ea8803fc910111e`, also the deployed image revision at audit time.
- Preserve the original eight worktrees, including their uncommitted and untracked files, before integration.
- Use an isolated remote integration branch; never overwrite original working files.
- Keep current group/privacy gates, command scopes, durable photo receipts, product deletion, order/payment behavior, dark/light readability and POST login throttling.
- Channel ingestion remains explicitly opt-in and disabled by default. Carry migration files without applying them to production.
- No product/customer writes, live Telegram messages, deployment, or production migration during consolidation.
- Update `PROJECT_STATE.md` for the verified integration commit and every push as required by `AGENTS.md`.
- Main pushes/merges trigger Coolify and require explicit user go under repository instructions. Prepare a fully reviewed branch/PR before that final decision.

## Findings that determine merge order

1. Admin UI worktree commits are already ancestors of current origin/main.
2. All eight operations working-file changes equal the current base after EOL normalization, including migration114.
3. VIP-channel changes are already integrated or superseded by current privacy/navigation/photo workflows.
4. Rate-limit verification files match current base; the older test worktree would weaken POST login protection.
5. All six nested release dirty/new files are already in current base, including protected product deletion.
6. The internal-ops branch's ten changed files exactly match current base; its ignore change is also present.
7. Main's uncommitted channel ingestion/review changes must be compared individually; newer base code takes precedence over stale full-file copies.
8. Confirmed unique donor scope: channel import/review and selected customer UX. Donor `sql/115_telegram_channel_import.sql` must become `sql/119_telegram_channel_import.sql` because current origin already owns115-118. The entire older webhook/client/menu cannot be copied.

## Phase 1: Reversible snapshots and verified base

- [ ] Save each worktree's HEAD, branch, staged/unstaged binary patches, untracked files and SHA256 manifest in a protected backup directory.
- [ ] Preserve detached heads in backup refs and create/verify a repository bundle.
- [ ] Create `/opt/worktrees/gdt-consolidation-20261103`, branch `codex/consolidate-galeriedutemps-20261103`, from origin/main.
- [ ] Prepare independent installed dependencies using the unchanged lockfile; no production `.env` is copied.
- [ ] Run the existing complete suite through `npm run test:db`, which creates a throwaway loopback-only PostgreSQL16 instance. Record baseline result.

## Phase 2: Integrate only the remaining developments

- [ ] Record a per-file donor disposition (already integrated, superseded, or imported) for all eight worktrees.
- [ ] Import unique channel-ingestion schema, durable DB model, admin review UI, protected integration and corresponding regression tests from the original main snapshot.
- [ ] Rename migration115 to119 and update every test/doc reference. Keep upstream115-118 unchanged.
- [ ] `src/lib/db/bilder.ts`: carry optional transaction executor. `src/lib/db/produkte.ts`: carry extracted transactional record creator while preserving public product API.
- [ ] `src/lib/telegram/client.ts`: add only `edit_date` and `edited_channel_post` update types to current client.
- [ ] Webhook: insert authenticated channel/edited-channel branch before current ignore, preserving latest private/group isolation, scoped commands, durable photo receipts, retry behavior and protected product deletion.
- [ ] Copy unchanged-upstream donor `rich-messages.ts` and draft-review link; customer-commands merge retains current `/tg/wunschliste` web_app and aliases. Merge public/linked bot-help text without replacing newer role menus.
- [ ] Union customer-navigation tests rather than replacing current tests; add donor import/media/review/webhook/database tests and customer-UX tests against latest behavior.
- [ ] Resolve overlaps against current webhook routing, Telegram client/menu, catalog database functions and navigation; never replace these wholesale with older files.
- [ ] Carry forward customer UX changes only when absent and compatible with the current connected-experience implementation.
- [ ] Keep new import activation off; preserve originals and current production state.
- [ ] Use the existing feature regression tests to expose missing behavior before adding integration hunks; add tests only for actual overlap regressions.

## Phase 3: Verify, review and deliver

- [ ] Complete disposable PostgreSQL suite with no unexpected skipped tests.
- [ ] Run `npx tsc --noEmit`, scoped lint, `git diff --check` and production build without production credentials.
- [ ] Independent code/anti-regression review covers webhook authentication, private chat/group isolation, disabled imports, late/duplicate edits, image visibility and migration immutability.
- [ ] Fix review findings and rerun affected checks; broaden only if changes justify it.
- [ ] Verify original worktree statuses/content still match snapshot manifests.
- [ ] Update PROJECT_STATE and consolidation documentation; create a verified feature-branch commit.
- [ ] Push feature branch, open draft PR, inspect relevant CI and attach it to this task.
- [ ] Deliver concrete change list, verification evidence, preserved backup locations and production activation requirements. Request main/deployment approval only after the reviewable result exists, quoting the repository rule if approval is needed.
