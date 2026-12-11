# Product location and individual sourcing

Owner approves alignment with Instagram: existing Almaty stock and goods dispatched from Austria/Vienna, a contextual individual-search request path, and catalogue link for Instagram profile. Existing six products are mixed, so no blanket assignment. Owner wants a separate Galerie ad account; current Meta connection works but galerie.du.temps was not returned among authorized Instagram identities. No ads created/activated, no account assigned to another business, no budget set.

Architecture: validated optional `versandstandort` enum (unknown/almaty/austria) stored in existing product meta, separate from historical herkunft and operational stock_locations. Admin web/Telegram editors own the value. Public list queries project only this key, never whole private meta. Cards/detail/delivery note and existing Telegram captions use a shared normalizer/label helper. Unknown legacy data stays unknown until seller edits it; no inventory transfer, stock changes or data migration.

- [x] Add shared location labels/schema/editor transport; preserve unrelated meta via one atomic JSON merge even when attribute/sourcing/location update together. Test real PostgreSQL partial/combined writes, public projections and immutable stock/herkunft.
- [x] Add web and Telegram admin selects and product/list/detail location readback, retaining equal cards/themes and no availability claims for reserved/sold pieces.
- [x] Align delivery/home copy and add individual sourcing intent to existing website/Telegram contact flows with prefilled subject/message and visible links. No promised prices/dates/automatic reservation. Prepare exact Instagram profile link, do not edit account/profile without access.
- [x] Update existing product-channel captions with neutral location text, no duplicate posts; test via mocks only.
- [x] Targeted tests, TSC/lint, real-component browser previews and independent review. Document PROJECT_STATE and PR. No production writes, deployment, real bot messages, Meta account/ads/budgets or tracking changes.
