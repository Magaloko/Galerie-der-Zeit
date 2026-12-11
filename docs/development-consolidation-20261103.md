# Development consolidation — 2026-11-03

**Closed and released:** [PR21](https://github.com/Magaloko/GalerieDuTemps/pull/21) merged as `c2c622e` on2026-11-03; Coolify rollout and startup migration119 succeeded. Import remains disabled. The nine surplus copies were removed after verified archival on2026-11-04. Current status and full chronology: [development protocol](entwicklungsprotokoll-2026-11-05.md). Paths below describe the historical integration workspace, not additional surviving checkouts.

Base: `origin/main` at `7048774deaab06b84dd0cc7c9ea8803fc910111e`; identity `Magaloko/GalerieDuTemps` / `galeriedutemps`.
Target: `/opt/worktrees/gdt-consolidation-20261103`, branch `codex/consolidate-galeriedutemps-20261103`.

## Preservation and source disposition

All eight original working directories were preserved read-only through verification. Their old states are retained in snapshots; surplus directories were removed only after the later authorized cleanup. Snapshot root:
`/opt/backups/GalerieDuTemps/consolidation-20261103-20261103T201029Z`.
Each subdirectory records staged/unstaged binary patches, changed/untracked archive,
original index, complete source file SHA-256 manifest, HEAD and branch. `manifest.json`,
`SHA256SUMS`, `repository.bundle` and `refs/backup/gdt-consolidation-20261103/*`
allow recovery of both detached commits and uncommitted work. Ignored runtime dependencies,
secrets and mutable uploads are not product source and were not copied into the target.

| Original worktree | Snapshot | Source HEAD | Disposition |
|---|---|---|---|
| `/opt/workspaces/GalerieDuTemps` | `00-GalerieDuTemps` | `28de42c` | Import only missing channel intake/review and selected customer navigation; donor project state is historical, admin menu superseded. Never replace current webhook/client/menus wholesale. |
| `/opt/workspaces/GalerieDuTemps/.worktrees/telegram-release-f1892e6` | `01-telegram-release-f1892e6` | `f1892e6` | All six dirty/new files already match the base after EOL normalization, including protected product deletion; retain base. |
| `/opt/workspaces/galerie-admin-ui-20260924` | `02-galerie-admin-ui-20260924` | `e2441b6` | Clean admin UI commit is already an ancestor of base; retain base. |
| `/opt/workspaces/galerie-admin-ui-final-20260924` | `03-galerie-admin-ui-final-20260924` | `8427740` | Clean final admin UI commit is already an ancestor of base; retain base. |
| `/opt/workspaces/galerie-operations-20260924` | `04-galerie-operations-20260924` | `0643f00` | All eight dirty/new operations files already match base, including migration114 and explicit VIP image release; retain base. |
| `/opt/worktrees/galeriedutemps-vip-channel` | `05-galeriedutemps-vip-channel` | `c1ab693` | Channel posting/client/admin menu already integrated or superseded by role scopes, privacy and receipt flows; retain base. |
| `/opt/worktrees/gdt-rate-limit-test` | `06-gdt-rate-limit-test` | `c1ab693` | POST login throttling and GET/HEAD exemptions are newer on base; do not import older proxy/tests. |
| `/opt/worktrees/gdt-rate-limit-verify` | `07-gdt-rate-limit-verify` | `4912804` | Proxy/tests match base; TodayFeed/admin page changes already included and extended; retain base. |

The `codex/internal-ops-tracking` branch is also accounted for: the ten files from
e334ce5 and the a34535c ignore change already match the base; no cherry-pick is needed.

## Per-file unique donor handling

- `src/lib/db/bilder.ts`: optional transaction executor; `db/produkte.ts`: extracted record insert, preserving public product creator and catalog invalidation.
- `src/app/(admin)/admin/produkte/entwuerfe/page.tsx`: link to the protected review list.
- `src/lib/telegram/rich-messages.ts`: arrivals match their six actionable products, formal copy, menu/curator navigation, direct order buttons.
- New `db/telegram-channel-import.ts`, `telegram/channel-import.ts`, `telegram/channel-import-review.ts`, the complete admin `kanalimporte` subtree, five import suites and customer UX suite are imported.
- `client.ts`: only additive `edit_date` and `edited_channel_post` types. Keep current `setMyCommands` scope and caption editing.
- Webhook: only authenticated channel/edited-channel branch and imports. Keep current private/group isolation, product deep links, role scopes, durable photo receipt/retry, settings, payments and deletion.
- `bot-menu.ts`: public/linked discovery and curator copy, retaining latest admin help, role commands/settings and Mini App menus.
- `customer-commands.ts`: formal status/order responses and home/curator actions; retain current wishlist `/tg/wunschliste` web_app and `/favoriten` alias. Customer navigation tests are a union of donor and latest assertions.
- `telegram/product-delete.ts`: preserve migration119 provenance/RESTRICT and map only its exact FK deletion error to a clear Russian «Скрыть» instruction. Existing transaction/auth/storage behavior remains intact; no new-table reads are needed before119.
- Both donor documents carried forward with corrected current workflow and explicit historical verification context.
- Donor `sql/115_telegram_channel_import.sql` becomes **`sql/119_telegram_channel_import.sql`**. Existing migrations115–118 remain byte-identical to base.

## Activation and migration119

The integration was deployed after explicit user approval. Startup migration119 is applied; imports remain disabled. The following guards and activation requirements remain relevant.
A deployment with import disabled performs no new import-table writes or list reads.
The direct import-review detail path also checks configuration before reading import tables.
An enabled authenticated webhook whose tables are missing returns **503**, without ACK,
so missing migration119 cannot silently discard accepted imports. Deactivated imports
intentionally ACK channel updates without storing them; Telegram does not backfill them.

Migration119 was applied automatically during the authorized rollout and its ledger hash/RLS were verified. For a separately authorized import activation: confirm a current database/storage backup and restore test, recheck schema readiness, then select the exact active webhook account ID and numeric channel ID. Only then set
`TELEGRAM_CHANNEL_IMPORT_ENABLED=true`, `TELEGRAM_CHANNEL_IMPORT_ACCOUNT_ID` and
`TELEGRAM_CHANNEL_IMPORT_CHAT_ID` together. Verify webhook allowed updates include both
`channel_post` and `edited_channel_post`; its existing registration does not necessarily
subscribe to edited channel posts. This branch does not re-register Telegram webhooks.
Verify persistent image storage and the responsible bot's photo access before first review.
No historical import, automatic publication or live Telegram message is part of consolidation.

Uploads before a failed conversion can leave orphaned storage objects; product, image
rows and source linkage remain atomic. Later source edits flag review and never overwrite
a manually edited shop product. Telegram source deletions are not ordinary webhook updates.

## Verification evidence

Current run logs live beside the snapshots. Baseline, RED/focused checks and independent
final verification are recorded separately; historical donor counts are not current results.
- Baseline `npm run test:db`: 924/924 tests, 127 files; no skips (348.27s), `baseline-tests.log`.
- RED before production imports: 15 failures/8 passes across three existing-facing regression suites; the enabled channel-edit path incorrectly returned200 instead of retryable503, and customer results lacked next-action navigation. `integration-red.log` preserves the failing evidence. A donor admin-label test was adapted for the current established VIP name, without changing the admin menu.
- Focused `npm run test:db -- ...`: 74/74 tests in13 files, no skips (30.45s); includes migration119, real PostgreSQL concurrency/rollback/review fences and retained product/photo/delete database suites. `integration-focused.log`.
- Existing privacy/navigation/receipt suites: 37/37 tests in4 files (1.53s), `integration-existing-safeguards.log`.
- `npx tsc --noEmit`, changed TS/TSX ESLint and `git diff --check`: exit0. `integration-typecheck.log` / `integration-lint.log`.

- Review caught an obsolete donor editor path: redirect and converted-product link now use the existing `/admin/produkte/:id` route. Exact RED regression caught both failures before correction; GREEN4/4 (`integration-editor-route-red.log`, `integration-editor-route-green.log`).

- Further review-safety RED caught raw provenance FK failure and disabled detail reads. GREEN20/20 tests in3 files, including real PostgreSQL product/image/source rollback preservation; fresh typecheck, scoped lint and diff-check exit0. Logs `integration-review-safety-{red,green}.log`, `integration-review-typecheck.log`, `integration-review-lint.log`.

### Independent final verification and review

Fresh independent verification completed 2026-11-03 20:33 UTC on the unchanged 29-file candidate (`final-verification.json`); all five commands exited0 and SHA-256 fingerprints before/after were identical:

- `npm run test:db`: **960/960 tests in133 files, no skips**, against disposable loopback-only PostgreSQL16; `final-test-db.log` (352.98s command elapsed).
- `npx --no-install tsc --noEmit`: exit0; `final-tsc.log`.
- `npx --no-install eslint` over all23 changed TS/TSX files: exit0, no warnings; `final-eslint.log`.
- `git diff --check 7048774deaab06b84dd0cc7c9ea8803fc910111e`: exit0; `final-diff-check.log`.
- `npm run build`: exit0 with isolated placeholder auth secrets and no production environment/database credentials; `final-build.log`. Existing warnings comprise11 NFT tracing warnings for the dynamic uploads filesystem route, missing Next build cache and absent optional Sentry upload token. DB/theme/operator/features/sitemap fallbacks are expected without `DATABASE_URL`. Public Google font requests may occur during build.

Independent code/anti-regression review completed after fixing the obsolete editor route, narrowly handling only the provenance FK deletion error, and preventing disabled detail queries. No remaining blocking finding was reported. Immediately before the commit, all recorded command-log hashes and candidate file hashes were independently rechecked; only this audit and `PROJECT_STATE.md` then received documentation updates.

At 2026-11-03 20:37 UTC, all eight original HEADs, porcelain statuses, byte-for-byte Git indexes and complete tracked/untracked source file manifests were independently compared with the protected snapshots: unchanged. Evidence: `commit-preservation.json` beside `manifest.json`. No original working tree was modified.

## Rollout and cleanup outcome

After explicit user go, PR21 was merged on2026-11-03 20:51:35 UTC as `c2c622e`; Coolify finished deployment `ak4ldlkmau2fbeqamiigco58` at20:57:30 UTC. Migration119 was applied automatically at20:57:07 UTC by the existing migration-on-boot setting. Its ledger SHA256 matches the release file; both new tables have RLS. Import remains disabled and no webhook registration or live import test was performed. Public routes/database health and anonymous access denial were checked after rollout and again on2026-11-05.

On2026-11-04, after verified source/index/HEAD preservation, eight surplus registered worktrees and one separately archived historical P0 directory were removed. The remaining checkout is `/opt/workspaces/GalerieDuTemps`; project directory usage fell by4,162,015,232 bytes. All evidence and historical source archives remain under the snapshot root. The current detailed record and remaining activation requirements are in [the development protocol](entwicklungsprotokoll-2026-11-05.md).
