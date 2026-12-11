# Compact mini-app release - 2026-11-22

Owner authorized publication of all prepared work with "Live bringen alles".

- PR60: https://github.com/Magaloko/GalerieDuTemps/pull/60
- Tested head: `e9795af5d4f0eed38c956b9a049b9e386c58321a`.
- Main: `f931a5f797b5d7f7e0d4b9e16047143b9bb93d0a`; identical source tree.
- Coolify4263 finished2026-11-22 18:22:10UTC.
- Image: `ifw5pynmog6mou09fo57wsk6:f931a5f797b5d7f7e0d4b9e16047143b9bb93d0a`.
- Container1487c9fbb343 and application healthy.

## Changes and gates

Compact header, product creation action, horizontal process navigation, KPIs and open-work chart. All four chart links, actual counts and common scale retained. Stock notices removed only from the mini-app daily overview: unique items are normal inventory, not a pending task. Web dashboard and stock/payment/reservation logic unchanged. No migrations or demo-data transfer.

PR Build45053013943 and Test45053013993 succeeded. Normal and coverage runs each passed1764 tests in247 files; fresh migration/schema check passed. Local targeted tests12/12, TypeScript, scoped ESLint and diff-check passed. Main Build45054196072 passed; repeated main Test45054196011 was still running at18:23UTC. No source changes after tested PR head.

## Read-only production verification

Public health200 and database healthy. Short-lived existing-admin signed cookie kept in memory for internal GET /tg/admin200; compact home/KPI/work-list markup present. Three referenced CSS assets loaded;5px chart bars,44px row touch targets and removal of inventory-note styles verified. Local simulator endpoint404. Temporary verification file removed from application container. No browser screenshot, native Telegram interaction, layout-pixel or viewport-fit acceptance claimed: saved browser policy denied localhost access and was not bypassed.

All12 business-table fingerprints, critical environment and upload mounts unchanged from fresh preflight. Counts:62 products,58 product photos,3 customers,4 orders,5 order items,2 leads,3 lead messages,0 lead photos,0 commissions,0 affiliate attributions,2 channel accounts,134 migration-ledger rows. No business mutation or provider sends triggered.

## Recovery and local state

Private backup `/root/backups/galeriedutemps/compact-miniapp-release-20261122T180454Z` includes dump/baseline/restore/post-deploy proofs. Fresh dump restored into disposable PostgreSQL17 and all business-table hashes matched. Rollback image `rollback/galeriedutemps:before-compact-miniapp-20261122t180454z` retained. No production data or secrets copied into Git.

Local main fast-forwarded to deployed main. Final release documentation committed/pushed only on `codex/compact-miniapp-admin`, avoiding a second production rollout.
