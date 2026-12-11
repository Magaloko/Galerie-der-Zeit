# Product deletion from the Telegram list: released

The owner authorized publication with “Veröffentlichen” and confirmed the old Berndorf channel photos were deleted with “Gelöscht”.

PR56: https://github.com/Magaloko/GalerieDuTemps/pull/56. Reviewed head `3d223e2d29a2702feb0de2d44b480bcf1daf8e2d`, merge `df2b75b3ba01c7783a88515d1eb750bd9c9383d7`. Coolify deployment4238 finished; exact image running in healthy container `ec2b31be5366`.

“Удалить товар” is available below the full-editor link in an expanded product list card. A named confirmation precedes irreversible deletion. The existing server action preserves administrator authorization, name checks and all order/reservation/VIP/channel guards. Success removes the row and refreshes the current route; blocked deletion or network failure keeps the row and a persistent error. Duplicate deletion and competing row mutations are blocked while pending.

PR Build44948468775 and Test44948468786 passed:1574 tests in231 files, repeated with coverage; schema checks passed. Main Build44950081757 and Test44950081659 also completed successfully. The eight added row tests include red/green regressions for the missing control and an earlier save timer clearing a later deletion error. Independent review has no remaining important findings.

Before deployment, a private schema dump and table fingerprints were saved; rollback image `rollback/galeriedutemps:before-product-list-delete-20261121` retained. Deployment changed none of the checked business tables, critical environment values or storage mounts. Baseline contained97 products,3 customers,4 orders,6 leads and134 migrations; no migration was introduced. These are fresh release-time counts, not the older108-product baseline.

After the owner's deletion confirmation, only the uncertain Berndorf ledger row was replaced. The existing source synchronization function published product `c4422baf-b88d-41af-920f-aa8d4ad07016` with the current price14000KZT and three canonical photos. A one-shot guard prevents rerunning the runner. Each Telegram receipt was also logged outside the SQL transaction. The runner allowed60seconds for each Telegram request without retrying sends; application timeout settings were not changed.

Telegram acknowledged photo messages69,70,71 and product message72: https://t.me/galeriedutemps/72. Final ledger:one sent album, all three canonical photo URLs and message IDs stored, media state idle, product channel error null. The synchronization's repeated edits returned “not modified” and were accepted idempotently. Only `produkte` channel timestamps/error/updated timestamp and `telegram_product_posts` changed; price, stock, visibility and product content remained unchanged. Other uncertain publications were left untouched.

Live HTTP verification2026-11-21T21:21:24UTC: health, admin route and both deployed JavaScript assets200; delete label present in both assets. Public Telegram preview confirms product name,14000KZT, all three photo message IDs and the exact product button. These are HTTP/source checks; native Telegram visual interaction and an actual production product deletion were not exercised. Private backup and receipt evidence: `/root/backups/galeriedutemps/product-list-delete-release-20261121`. Final documentation is saved on the feature branch without a second main rollout.
