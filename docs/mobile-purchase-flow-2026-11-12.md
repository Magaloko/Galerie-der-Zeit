# Mobile product-to-order flow — 12 November 2026

## Result

Website phone product cards now put the available purchase action directly after the gallery rather than behind the specifications/sidebar contacts. The desktop card places the same order component before secondary contacts. Reserved, sold and zero-stock products offer a route to available pieces; inquiry-only/showcase/teaser products lead to the existing contextual reservation-request form and clearly say the request does not reserve automatically. Teaser prices are labeled on request. Primary website cart control is at least44px with dark text on coral.

Telegram product pages show a real on-page primary button near the price, sharing the native MainButton handler, variant selection and reentry guard. Sold/reserved/out-of-stock states cannot add items. Inquiry-only products lead to contextual contact; teaser price/variant data is withheld from this client boundary. A pending cart-navigation timer is cancelled on unmount, stale native callbacks become inert, and product keys reset client/gallery state on a different product.

Telegram now reuses the website gallery in compact full-width mode with all stored photos plus deduplicated legacy main/back photos, thumbnails, live compact swipe counter, keyboard/tap enlargement, full-image lightbox and focus return. Website layout remains the existing full gallery. Product name/price in Telegram use readable sans. Existing condition/material/dimensions are shown before the long story. Light/dark preference remains in effect.

Both product surfaces explain Kazakhstan delivery, usual dispatch from Austria, seller confirmation of cost/time, and tracking after dispatch. Links lead to existing delivery info or in-app product contact. No tariffs, timelines or free shipping are invented.

Telegram cart has a visible checkout button sharing the native handler. The single-flight guard prevents concurrent invoice requests, while busy/error/success feedback explains what happened. Cart remains until payment confirmation. The displayed subtotal is labeled as goods; the final amount including delivery is shown in the Telegram invoice. Existing API, stock checks, payment provider and successful-payment webhook remain unchanged.

## Verification and limits

-49 targeted tests across8 files:23 new gallery/order/client/render cases plus26 existing availability, product visibility, checkout-attempt and cart-calculation regressions. New action tests first failed without visible controls; gallery keyboard checks failed before enhancement. Review found a normal-gallery clamped-scroll feedback loop, reproduced by a scroll-event regression without the guard (exit1) and resolved with compact-only/lightbox guards.
- TypeScript, scoped ESLint and git diff checks pass without errors/warnings on changed sources.
-15 real-component/project-CSS browser cases: website320/390/1440px; Telegram same widths light/dark; reserved/sold/zero-stock/teaser/showcase; ordinary two-photo gallery. Third/last of8 photos, lightbox next/Escape, selected theme, no overflow or page errors; primary Telegram action within844px viewport and main actions at least44px.
- Additional browser checkout case with mocked local API: one request, visible busy/success, no overflow. Tests explicitly cover shared native/visible reentry, mixed currencies, API error/retry, cart preservation, missing optional native/haptic SDK and stale callbacks.
- Preview uses synthetic numbered SVG photos, mocked data/auth/Next/cart boundaries and local invoice responses. It does not prove a real payment or Telegram account login. No production orders, invoices, account changes, uploads or bot/customer messages were generated.
- Independent read-only review confirmed the gallery fix and final delta; no remaining important/critical findings.
- Full suite/coverage and production build run in PR CI. No heavy Next build on Windows. No migration or server API/provider changes.

## Release

Prepared on `feat/mobile-purchase-flow-20261112` from main0c9faac. Not deployed; current production remains0c9faac (available section). Spec/plan are under docs/superpowers. Publication requires owner Go for this feature.
