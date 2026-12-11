# Classic admin release - 2026-11-22

Owner explicitly authorized publication with "Опубликовать" after disclosure that browser visual acceptance remained blocked.

- PR62: https://github.com/Magaloko/GalerieDuTemps/pull/62
- Tested head: `5f182f300d4ad1df9cf67acda72f55cebea435ea`.
- Main: `857841cd323b67f0959038cd9432a4f17d1806ee`; identical source tree.
- Coolify4265 finished2026-11-22 21:09:42UTC.
- Image: `ifw5pynmog6mou09fo57wsk6:857841cd323b67f0959038cd9432a4f17d1806ee`.
- Container1262f97c6028 and application healthy.

## Scope and gates

Classic `/admin` dashboard and toolbar only. Compact operational heading replaces the personal greeting banner; readable action rows, smaller sans-serif metrics and neutral summary sections. Redundant stock warnings and low-stock widget removed. Existing routes, currency formatting, calculations, role gates and view switch retained. Storefront and native Telegram pages not redesigned. No migrations.

PR Build45068900441 and Test45068900419 succeeded. Normal and coverage runs each passed1799 tests in250 files; fresh migration/schema checks green. Local20 targeted tests, TypeScript, CSS parser and scoped lint passed with two pre-existing sidebar-effect warnings. Main Build45070110803 passed; repeated main Test45070110710 still running at21:11UTC.

## Read-only live verification

Public health200/database healthy. Internal `/admin`200 under a60-second encrypted Auth.js session for an existing active administrator; normal Auth.js role refresh remains enabled. Secret/token kept in memory, not printed or persisted. Installed Auth.js JWT dependency bundled into a temporary verifier because the standalone application does not expose the package for direct import; no dependencies installed on production and no application auth changes. Temporary verifier removed from container.

Verified compact heading, toolbar and real product/paid-order actions; removed single-unit/low-stock notices; all3 referenced CSS assets loaded with new classic selectors. Public `/katalog` and `/tg` returned200 and contained no Classic shell. No screenshot, native Telegram interaction, viewport-fit or pixel-layout acceptance claimed; saved browser policy was not bypassed.

All13 business-table fingerprints, critical environment and upload mounts unchanged. Counts:62 products,58 product photos,3 customers,4 orders,5 order items,2 leads,3 lead messages,0 lead photos,0 commissions,0 affiliate attributions,2 channel accounts,134 migration-ledger rows,0 tasks. No business mutations or provider sends triggered.

## Recovery and local state

Private backup `/root/backups/galeriedutemps/classic-admin-release-20261122T205241Z` contains dump/baseline/restore/post-deploy proofs. Fresh dump restored into disposable PostgreSQL17 with matching13 table hashes. Rollback image `rollback/galeriedutemps:before-classic-admin-20261122t205241z` retained. No secrets or production data committed.

Local main fast-forwarded to deployed main. Final documentation committed/pushed only on `codex/classic-admin-cleanup`, avoiding another production rollout. User screenshot attachments left untouched and untracked.
