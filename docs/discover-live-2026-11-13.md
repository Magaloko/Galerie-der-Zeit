# Category discovery live — 13 November 2026

The owner authorized publication. PR42 and its PR40 prerequisite are merged. PR41 remains separate and unpublished.

- Live commit: `618036eb7c29ef244744240690096d8f4077cd37`.
- Coolify deployment4100: finished; the new application container is healthy.
- Premerge CI:199 test files passed normally and with coverage; schema and build passed. Main build43468672133 passed. Main test43468672174 passed including coverage.
- Runtime readback: product data including metadata, prices, stock, visibility and reservation fields; migration ledger; relevant runtime configuration and persistent mounts match the predeployment baseline.
- Rollback image retained as `rollback/galeriedutemps:discover-before-20261113`; private baselines remain on the server under `/root/backups/galeriedutemps/discover-20261113`.
- Public discovery API: filtered list and deduplicated photo gallery, DTO whitelist, no-store, invalid pagination400 and missing product404 passed.
- Four live UI cases:320/390px in light/dark, actual deployed components and public product APIs, photo change, skip, undo, inquiry open/close and grid round return passed without page errors or horizontal overflow. Telegram SDK/auth were simulated locally; non-read requests were intercepted. Native Telegram authentication was not retested. No real messages, favourites, orders or payments were created.
- Start, login, customer login, recovery and health return200; Google and Telegram signin entries redirect302.

Screenshots and machine-readable results: `docs/verification/discover-live-20261113/`. This documentation branch records the completed rollout without requesting another deployment.
