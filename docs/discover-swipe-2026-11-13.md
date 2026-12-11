# Telegram category discovery — 13 November 2026

The owner approved the proposed category discovery experience. Selecting a category opens one product at a time. Swipe right saves to the existing wishlist, left skips for the current round, and up opens a product-bound inquiry. Visible buttons provide the same actions. Sending an inquiry always requires explicit submission. Grid view remains available.

Photo navigation uses taps on the photo edges and explicit previous/next buttons, keeping it separate from product gestures. Full names, category, price, location and detail links remain visible. A fixed action dock stays above the Mini App navigation in both catalogue themes. Undo restores skipped products and removes a saved favourite only when that action actually created it.

Rounds persist in browser memory through grid/details navigation, reset on reload, and never create permanent dislikes. Shared in-flight locks and acknowledgements preserve the correct product when navigation occurs during saving. Search/category navigation cancels stale search debounce timers. Photo errors fall back to the main thumbnail and allow retry.

## Public data and availability

The dedicated public discovery API returns an explicit DTO whitelist, including for admins. It uses filtered, deterministic pagination and a fresh available-product gallery lookup. Inactive, hidden, sold, reserved, zero-stock and inactive-category products are excluded. Teasers disclose no price. Gallery URLs are canonical, ordered and deduplicated. No migration is required. Wishlist POST adds an `added` receipt without changing existing consumers.

## Verification

- 68 targeted tests across 11 files passed (67 in the combined run, then the affected 4 files / 27 tests including the added debounce regression). This includes 12 new real PostgreSQL cases.
- TypeScript passed; scoped ESLint: zero errors, three existing catalogue effect warnings.
- Eight actual-component/CSS browser cases passed: 320×900, 390×844, 768×1024, 390×667, each light/dark. Gestures, photo taps, undo, wishlist, explicit inquiry, focus restoration, grid round resume, reload reset, fixed dock, reduced motion and horizontal overflow were checked.
- Independent review found no remaining important or critical issues after fixes to photo fallback, in-flight round state and scroll locking.

Browser API/SDK boundaries were local fixtures; sample images came from public product pages. No real Telegram/channel messages, orders, payments or production data writes were performed. Native authenticated Telegram acceptance remains a release check. Screenshots and browser results: `docs/verification/discover-swipe-20261113/`.

## Release

Branch `feat/telegram-discover-swipe-20261113` is based on PR40 (`8caa65e`) and should follow its merge. It is independent of the pending PR41 albums/editor work. Full CI runs in the pull request. No deployment is included; production remains `96efffd` from PR39.
