# Task workflow release - 2026-11-22

Owner explicitly authorized publication with "Live machen".

- PR61: https://github.com/Magaloko/GalerieDuTemps/pull/61
- Tested head: `d640ac370d31eaa2f96e71c53626e64eae1bbc4e`.
- Main: `455c3ece0090a4520d197e4eb4516ed29f2cd8eb`; identical source tree.
- Coolify4264 finished2026-11-22 19:05:48UTC.
- Image: `ifw5pynmog6mou09fo57wsk6:455c3ece0090a4520d197e4eb4516ed29f2cd8eb`.
- Containeraf3400416605 and application healthy.

## Scope and gates

Consistent task header/back navigation, native creation through existing CRM task storage, source/creator/context display and open/mine/unassigned/completed filters. Fresh active-admin authentication and strict input validation; actor identity comes only from the server. Date input uses device time and sends absolute timestamps; list displays Almaty time. Pending/double-submit protection and retry fields preserved. Existing VIP creation trigger and withdrawal protection unchanged. No migration or automatic task generation from messages.

PR Build45057419165 and Test45057419204 passed. Normal and coverage runs each passed1787 tests in248 files, including database integration; fresh migration/schema check green. Local32 UI/action tests and5 PostgreSQL tests, TypeScript/scoped ESLint/diff-check previously passed. Main Build45058443400 passed; repeated main Test45058443457 still running at19:07UTC.

## Production verification

Public health200/database healthy. Short-lived signed existing-admin cookie kept in memory for read-only task list, mine/unassigned/completed filters and creation route: all200. Task-header markup, create entry,3 CSS assets and15 JavaScript assets verified, including native task form/date input. Simulator endpoint404. Temporary verification file removed from app container. No production task submitted or edited, no provider sends. No screenshot, native Telegram interaction or layout-pixel acceptance claimed because saved browser policy denied access and was not bypassed.

All13 business-table fingerprints, critical environment and upload mounts unchanged. Counts:62 products,58 product photos,3 customers,4 orders,5 order items,2 leads,3 lead messages,0 lead photos,0 commissions,0 affiliate attributions,2 channel accounts,134 migration-ledger rows,0 tasks.

## Recovery and local state

Private backup `/root/backups/galeriedutemps/task-workflow-release-20261122T185117Z` contains dump/baseline/restore/post-deploy proofs. Fresh dump restored into disposable PostgreSQL17 with all13 table hashes matching. Rollback image `rollback/galeriedutemps:before-task-workflow-20261122t185117z` retained. No production data/secrets committed.

Local main fast-forwarded to deployed main. Final documentation committed/pushed only on `codex/miniapp-task-workflow`, avoiding a second production rollout. User screenshot attachment left untracked and untouched.
