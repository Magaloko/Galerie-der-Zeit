# «Доступные» — 12 November 2026

## Behavior

- Website entry `/dostupnye` redirects permanently to `/katalog?available=1`. Named section switch in catalogue, home menu/CTA, header catalogue dropdown/mobile menu, footer and Instagram archive.
- Telegram entry `/tg/dostupnye` redirects permanently to `/tg?available=1`. Section switch and hint follow the existing light/dark preference.
- One inventory source: existing active, published, unsold, positive-stock, non-hidden products plus `reserviert_bis IS NULL OR reserviert_bis <= now()`. Existing public teaser items remain eligible for inquiries, with price masking unchanged.
- Rows, result counts and category counts use the same reservation rule. Category filters, search, sorting, pagination and reset retain availability. Ordinary catalogue and product URLs remain unchanged.
- Existing catalogue cache invalidation applies; automatic reservation expiry becomes visible within the existing cache TTL. Availability at checkout remains authoritative. No migration or manual availability state.
- `/katalog` remains canonical to consolidate filtered listings; redirect aliases are not added to the sitemap. Telegram remains non-indexable.

## Verification

- 34 targeted tests across six files, including four isolated PostgreSQL cases, nine server/client integration checks and 21 existing navigation/home regressions.
- TypeScript passes. Scoped ESLint has zero errors and four pre-existing effect warnings in catalogue/header.
- Nine browser cases using actual TSX and project Tailwind CSS: website320/390/1440px; Telegram320/390/1440px in light/dark. Selected section visible, controls at least44px, no page errors or horizontal overflow. Data, auth and Next boundaries are mocked in this component preview; this is not a production end-to-end test. Screenshots and metrics: `docs/verification/available-section-20261112`.
- Independent read-only source review found website header search dropped availability; fixed and covered for available/ordinary searches. Reviewer confirmed resolved, no remaining important findings.
- Full production build and full suite are delegated to PR CI; no resource-heavy Next build on the Windows host.

## Release state

Prepared on `feat/available-section-20261112`. Not deployed: main remains the SEO release `d6cf841`. No production products, reservations, categories or bot messages were changed. Isolated PostgreSQL fixture and preview server are removed after verification. Main merge/deploy requires a separate owner Go.
