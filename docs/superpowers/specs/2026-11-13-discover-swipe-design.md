# Telegram category discovery

The owner chose the recommended approach shown in chat: selecting a category opens large product cards automatically, with a switch back to the normal grid. Right saves to the existing wishlist, left skips for the current round only, up opens a product inquiry. Product detail remains available by a visible link; tapping left/right halves of the photo browses pictures rather than deciding about the item. Visible buttons cover every gesture and undo restores the last decision. Theme follows the existing catalogue setting.

## Approaches

Automatic category entry with a grid escape was recommended and accepted. An optional discovery launcher from the grid was considered but makes the requested category-to-swipe path less direct. A separate app/recommendation engine would duplicate the existing catalogue and wishlist; this is a view of the same public products.

## Boundaries and choices

- Mini App only. No change to website grid, ordering, checkout or channel publications. Work independently from album PR41, on PR40's location/copy baseline.
- Only publicly available, published, active, non-reserved pieces in the selected category and current filters. Always use a public-only API even for an administrator viewing as a customer. Explicit DTO whitelist; no private stock counts, sourcing, variants or internal notes. Teaser price is null.
- Load pages of20 rather than silently ending after the existing catalogue's48-item limit. Deduplicate IDs and use deterministic SQL ordering. Errors expose retry; never show a completed round after a failed page.
- Fetch all photos lazily for the current item through a fresh public-availability check. Photo errors keep the known main photo and a retry action; unavailable items lose save/inquiry actions. Photo order is main-first with legacy fallback and URL deduplication.
- Round state lives only in browser memory, bounded to recent query contexts. Grid toggles and product-detail returns can resume it; reloading/reopening the app starts fresh. No permanent dislikes or customer profiling. Reset explicitly starts another round.
- Saving is idempotent POST to the existing wishlist. Do not advance on failed save. Undo removes a favourite only when the server acknowledged that this action newly inserted it; an already-saved piece remains saved. Undo failure keeps the current position and offers retry.
- Up opens a native modal sheet containing the existing product-specific contact form. Nothing sends until explicit submit. Closing restores the same card. Product IDs/slugs are bound to the selected item. Background is inert while open; escape, close and focus return work.
- Gesture area is the photo; text can scroll normally. Pointer distance/direction thresholds distinguish tap, left/right/up and cancelled/downward movement. Photo navigation buttons, details and actions do not initiate a drag. Respect reduced motion. Temporarily suppress Telegram's body-collapse gesture when supported, restoring the previous setting on exit.
- New unconfirmed implementation choices: page20, memory-only round lifetime, gentle card entrance/drag feedback, optional read-only shortlist progress. No new dependencies, database migrations, recommender, automatic messages or paid actions.

## Acceptance

Category entry/default, grid escape, filter preservation, right/left/up and visible controls, no accidental send, all-photo browsing, exact product inquiry context, undo with existing/new likes, failed request retry, category change during async request, more than one page, empty/end state, unavailable products, light/dark320/390/768px, reduced motion and keyboard focus are covered by meaningful tests and browser preview. New public API must be tested for hidden/reserved/sold/teaser/private-field protection. No live channel messages or deployment.
