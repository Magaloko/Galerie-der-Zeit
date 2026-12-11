# Inbox release - 2026-11-22

Owner authorized publication with "passt so, live stellen".

- PR: https://github.com/Magaloko/GalerieDuTemps/pull/59
- Reviewed/tested head: `7e51bad42516fd0e05dbbf29f6b7636496c5778f`.
- Main merge: `ec665f0dd98220ae235251b55e343b8e1ae68266`; identical source tree.
- Coolify deployment4261 finished2026-11-22 16:39:57UTC.
- Exact image: `ifw5pynmog6mou09fo57wsk6:ec665f0dd98220ae235251b55e343b8e1ae68266`.
- Container759b97becba0 and application healthy.

## Verification

PR Build45043634440 and Test45043634447 succeeded. Both normal and coverage runs passed1759 tests in247 files. Fresh migration/schema check passed. Additional local Auth.js/order regressions passed10/10. A previous full local run was not claimed green; GitHub's complete clean-environment runs are the release gate. A pre-existing optional PageProps default on the Telegram orders page was removed after the extra local Webpack build exposed its generated-type conflict.

Main Build45044640322 passed; repeated main Test45044640537 was still running at16:44UTC. No source changes after the tested PR head.

Public health200, database healthy. Short-lived signed existing-admin session used in memory for read-only internal inbox GET200. All15 referenced JS assets loaded; selection/delete implementations and archive navigation present. Initial plain HTML checks did not contain client controls because TelegramAuthGate defers children; asset checks replaced those invalid expectations. No live browser/native Telegram interaction or destructive smoke claimed. Local simulator endpoint returned404.

All12 business-table fingerprints, critical environment and upload mounts unchanged. Counts:61 products,58 product photos,3 customers,4 orders,5 order items,6 leads,5 lead messages,0 lead photos,0 commissions,0 affiliate attributions,2 channel accounts,134 migration-ledger rows. No production business mutations, migration or provider sends.

## Recovery and local development

Private backup `/root/backups/galeriedutemps/inbox-release-20261122T161702Z` contains dump, baseline, restore verification and post-deploy fingerprints. Dump restored into disposable PostgreSQL17 with matching table hashes. Rollback image `rollback/galeriedutemps:before-inbox-20261122t161702z` retained. No secrets or production dump copied to repository.

Local main fast-forwarded to deployed main. Isolated localhost3010 preview restarted; synthetic example messages remain local. Final documentation committed only on feature branch to avoid a second production rollout.
