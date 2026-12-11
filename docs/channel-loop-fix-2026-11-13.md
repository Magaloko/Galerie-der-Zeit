# Continuous discovery and channel product corrections

The owner requested a return to the first product after the final card, working channel product viewing, and all photos in product posts.

Discovery now uses the complete loaded selection cyclically after pagination terminates. Failed pages remain retryable. Undo crosses the loop boundary and server wishlist insertion receipts remain intact. One-product selections stay reachable without automatic additional saves.

The configured bot was checked read-only: stored/actual username match, Main Mini App enabled, webhook present and no queued updates. Channel buttons now open the Main Mini App using startapp=item_UUID or ask_UUID. Telegram passes tgWebAppStartParam to the root; a parameterized public-only lookup resolves the exact encoded product route or prefilled inquiry. Invalid or unavailable products remain on the catalogue. A start parameter grants no identity or permissions. Existing private bot /start links remain supported.

PR41's reviewed album/editor implementation is integrated with the live discovery baseline. Migration128 is additive. All canonical photos are sent in batches of at most10 with durable message receipts and uncertain-send protection. Legacy photo posts keep their primary message; missing photos append at the current channel timeline position. Telegram cannot insert them into an old album. No unrelated products will be published during the existing-post reconciliation.

Verification:133 unique targeted tests across12 files, including21 real PostgreSQL cases. The combined run passed132 and exposed one stale expected botchat URL; its corrected33-case delta and the18 deck cases passed. TypeScript and scoped lint pass without errors or warnings. Eight actual component/CSS browser cases320/390/768px in both themes cover looping, gestures, photos, wishlist, inquiry, undo, grid return and reload. Independent review reports no important remaining findings. API/SDK boundaries in local browser fixtures are mocked; no real messages or production data changes during these checks.

Full CI, deployment and reconciliation results will be recorded after publication. Live baseline is618036e. Preview results: docs/verification/channel-loop-fix-20261113.

Telegram reference: https://core.telegram.org/bots/webapps#launching-the-main-mini-app

## Published verification

Live commit28f34785b21b7163e3d9921f7a87570e92cf0bfe, Coolify4102 finished, new container healthy. PR CI203 test files passed normally and with coverage; schema/build passed. Main test43520891198 and build43520891218 passed.

Migration128's ledger and file hash match. All older migrations, product data including metadata/prices/stock/visibility, relevant runtime configuration and mounts match the release baseline. Rollback image retained as rollback/galeriedutemps:channel-loop-before-20261113; private readbacks remain on the server.

Four live UI cases320/390px in light/dark passed against actual public APIs: photo navigation, skip, undo, grid return, complete selection loop and undo across its boundary, exact UUID product redirect and product-bound inquiry route with a blank message. Telegram SDK/auth were local fixtures; non-read requests were intercepted. Native Telegram login was not repeated. Start/login/recovery/health200 and provider entry302 checks passed.

The existing channel was reconciled using the verified application synchronization function with create=false and a guard requiring exactly the three known tracked products. It preserved primary messages23,19,24. Telegram acknowledged9 plus4 new photo messages, all with unique durable IDs; final canonical counts10/1/5 match the product galleries. All media states are idle and sync errors null. Existing product buttons were updated through successful edit calls. No previously unposted product was published. Old-post additions appear at the current channel timeline position.

The one-off runner used the same source synchronization logic with a fresh-read Next cache shim outside the web runtime; tokens stayed in the container environment/database. Local disposable PostgreSQL, SSH tunnel and preview were removed. Live screenshots/results: docs/verification/channel-loop-live-20261113.
