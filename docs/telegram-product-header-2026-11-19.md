# Telegram product header — 2026-11-19

Requested from the mobile product screenshot: make the top feel like a header and make catalogue/next-product navigation prominent. Small, scoped change on `feat/telegram-product-header-20261119`, based on main0fc40194.

Replaces the small catalogue text with a sticky branded header, a48px minimum return button and a contrasting next-product button. Existing catalogue light/dark tokens, visible focus and reduced-motion preferences apply. At320px the next label wraps naturally without horizontal overflow. Native Telegram chrome and purchase controls keep their existing behavior.

Next product uses published, active, in-stock, unsold catalogue entries, excludes hidden products and the current item, orders by publication date plus ID, and wraps to the first item. A single-item catalogue or failed lookup retains the catalogue return without a next link. Only slug is selected. No migration or production data change.

Validation: new render checks failed before implementation, then passed. Targeted suite21/21 passed,0 failed/skipped, including real isolated PostgreSQL filtering/wrap checks and existing mobile purchase tests. TypeScript, changed-file ESLint and production build passed on pinned dependencies. Built-app browser check with synthetic Telegram SDK and separate TLS PostgreSQL:390px light and320px dark, next product to teaser, return to catalogue, header position sticky/top0. Screenshot evidence in `docs/verification/product-header-20261119/`. No real customer account, message, email or payment created.

Published after explicit user instruction “Опубликовать”: PR51 merged20:02:06UTC as c5be35ffdd241944591d901f308fb29161f45023, identical source tree to tested383f515f. PR Build44602534638 and Test44602534625 green:1498/1498 tests in216 files both normally and with coverage; fresh migration/schema check green.

Private read-only baseline and container configuration saved under `/root/backups/galeriedutemps/product-header-release-20261119`; rollback image `rollback/galeriedutemps:before-product-header-20261119`. Dry-run found no pending SQL; no migration applied. Coolify4222 finished20:06:33UTC, exact imagec5be35ff/containerb92bf6364d8f healthy. Post-release comparison: all108 product business digests,3 customer rows, lead/message/order IDs (4 orders), migration ledger, critical environment and persistent mounts unchanged.

Live health/DB, infra, sitemap, web catalogue and product-header HTTP checks passed. Production app/assets rendered through a local read-only proxy with a guest Telegram SDK/auth fixture:390px light/320px dark, next product from dessert knife to rose bowl and return to the real catalogue passed. All requests forwarded to production were GET/HEAD; fake authentication stayed local and other mutation methods were blocked. Screenshots `live-header-light.jpg` and `live-header-320-dark.jpg` show actual public products. Native Telegram identity/auth was not retested for this visual-only release. No real account/message/mail/order/payment created. Temporary preview and isolated test resources stopped.

Main Build44604468152 and Test44604467943 green:1498/1498 tests twice,216 files,0 failures/skips, coverage completed20:13:35UTC; migration/schema check passed. Final docs-only [skip ci] records the release without another application rollout.
