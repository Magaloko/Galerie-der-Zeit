# Telegram operations — 2026-09-24

## Implemented release candidate

- Paged product list (30/page), preserved search/status and explicit retry on database errors.
- Daily operations shortcuts, native-only secondary menu, shared readable admin typography.
- Daily paid order totals separated by currency and Almaty business date.
- One existing CRM task per VIP interest, automatically assigned to an active preview creator where possible. Repeated clicks preserve progress; withdrawal cancels open work; renewed interest reopens the same task.
- Admin-only task status, ownership claim and next-step notes inside the VIP detail screen. Overview shows interest and open-task counts.
- Atomic, idempotent conversion to one linked hidden zero-stock product draft. Public title, description and price are copied; private source and images remain private. Product must be reviewed before receiving stock or publishing. Converted previews cannot be published again.
- Admin-only Excel-compatible CSV of paid-order history including subsequent order/payment status, with currency preserved and spreadsheet formula escaping. This is an on-demand export, not a live Excel synchronization or profit report.
- New product channel posts record message IDs; concurrent/repeated requests do not produce a new send. Ambiguous network outcomes require manual review, rather than an automatic resend. Older messages without stored IDs cannot be reconstructed automatically.
- Channel worklist identifies posts for depleted products with a paid order and opens the original post.

## Remaining decisions and follow-up

- Telegram Bot API deletion is limited to messages younger than 48 hours. User choice pending: manual deletion task versus a sold label and removal of the purchase button for older posts. No customer announcements are sent during rollout.
- Product draft transition preserves the private VIP image library. The archived preview offers an explicit public-photo release checkbox and transfer action. Transfers reuse the upload pipeline, verify the reviewed image set under lock, and do not duplicate product images on repeated clicks. Original private files remain private; authorized public derivatives are separate media renditions.
- Existing products can be linked by unique article code instead of creating a new draft; their data and stock remain unchanged.
- Validate the existing Excel/Sheets file and desired column mapping before configuring live synchronization.
- Actual channel publishing cadence, invitations and conversion measurement require a real pilot with staff/customer use; documentation is not evidence of business results.

## Pilot content (draft, not sent)

Suggested test: two curated releases each week, each with a small coherent selection.
Post structure: title; own photographs; known material/period; dimensions; condition and visible defects; price if available; one product/inquiry link. Do not invent provenance.
Weekly review: published pieces, qualified inquiries, reply time, paid orders and acquisition cost per sold piece. Compare amounts within each currency.

## Deployment verification

Migration 114 is additive. It backfills tasks for active interests and does not change product stock, orders, payments or send Telegram messages. Verify it against disposable PostgreSQL before production. Retain pre-release commit as rollback; additive tables/columns can remain on application rollback.
