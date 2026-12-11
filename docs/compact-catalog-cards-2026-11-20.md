# Compact catalogue cards

The mobile web catalogue screenshot shows a large empty block between a product title and its condition/price. `ProduktGrid` used `auto-rows-fr`, while each `ProduktKarte` filled its grid cell, expanded its information area and pushed its condition to the bottom with `mt-auto`. A long title elsewhere could therefore expand unrelated rows and create the gap.

The grid now uses natural row heights and top-aligned cards. Cards and their information areas no longer grow to fill the row. Condition follows the text in normal flow; the price loses its reserved64px height and12px top padding. Internal spacing and row gaps are reduced. Full names, photos, location notes, condition, currency, discounts and existing actions remain unchanged. Only utility classes in two existing components change; no data or schema changes.

Validation: changed-file ESLint0 errors,1 pre-existing `Date.now()` render-purity warning on unchanged line58; `git diff --check` passed. No new implementation-mirroring CSS tests were added.

Visual verification is incomplete. Browser connector was unavailable; native Computer Use then stopped because it could not determine the browser URL confidently. No further UI actions were attempted. An isolated scratch preview was stopped and its tunnel removed. Its attempted `/__catalog-preview` route returned404 (Next private folder convention); if resuming the visual check, use a public fixture route name instead. No screenshot or browser-layout pass is claimed.

Prepared on `fix/compact-catalog-cards-20261120` from main a0c0d627 and published following the user's explicit “Опубликовать”. PR [53](https://github.com/Magaloko/GalerieDuTemps/pull/53) merged at 01:59:30 UTC as `8fedb3a3d16feb7cd835cb2edda1f5b9bb0a7768`; its tree matches the reviewed c39c5a8e exactly.

Coolify deployment 4224 finished at 02:03:17 UTC. The exact merge image is healthy in container `82a1498a6983`; application status is running:healthy. Live URL: https://galerie.apps.dadakaev.tech/katalog.

Read-only production checks at 02:05 UTC: health including database, infra, sitemap, /links, /tg and /katalog all returned 200. All 18 rendered catalogue cards use the compact markup, normal title/condition/price order and loaded top-alignment CSS; old expanding/minimum-height classes are absent. Both existing WhatsApp URLs remain present. These are HTTP/source/CSS checks, not pixel-layout or Instagram-device verification. Evidence: `verification/compact-cards-20261120/live-http.json`.

Private baseline and rollback metadata: `/root/backups/galeriedutemps/compact-catalog-release-20261120`; rollback image `rollback/galeriedutemps:before-compact-catalog-20261120` references the previous 2e674355 release. Read-only migration dry-run found zero pending migrations; no SQL changes were included. Post-release comparison confirmed the complete migration ledger, product business data (108), customer rows (3), orders (4), lead/message/order IDs, critical environment and persistent mounts unchanged. No messages or orders were created.

PR Build 44649490488 and Test 44649490542 succeeded: 218 files and 1502 tests passed in both test and coverage runs, with migration/schema checks green. Main Build 44657562240, Test 44657562299 and migration/schema checks passed: 1502/1502 tests in 218 files in both test and coverage runs, zero failures/skips; coverage completed at 02:09:29 UTC. Final documentation-only [skip ci] commit does not change the deployed application.
