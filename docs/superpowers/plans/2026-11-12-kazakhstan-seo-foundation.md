# Kazakhstan SEO foundation

The owner confirmed that the business currently consists of Instagram and the online storefront. Prepare a feature PR; do not deploy, modify production records, invent a Kazakhstan address, payment options, delivery costs, authenticity claims, or translations.

1. **Public discovery:** investigate the sitemap/public-product visibility mismatch and empty category navigation. Keep private/inactive categories private. Fix queries and cache invalidation where necessary; regression-test visibility against PostgreSQL fixtures. Sitemap URLs must resolve to public pages.
2. **Instagram links:** preserve archive previews but expose named, ordinary product anchors outside dialogs. Link only publicly visible products, including in API/data output. Keep posts without products usable. Verify rendered links without interaction.
3. **Online business facts:** remove visitor directions, fictional hours/address, and physical-store structured data. Preserve legal/invoice settings. Explain ordering and Kazakhstan delivery using only confirmed information. Preserve the requested hero and existing inquiry flows.
4. **Search metadata:** remove fictitious language alternates, keep a truthful Russian language declaration until real localized URLs exist, use one site URL, add factual product metadata/OG fallbacks and correct manufacturer/seller semantics where known.
5. **Verification:** run relevant existing and new behavior regressions, TypeScript and scoped lint, isolated browser verification of the actual pages using boundary fixtures, and independent review. Save evidence and PROJECT_STATE, push PR. Full CI runs in GitHub; no heavy local Next build (previously stalled Windows).

Unknowns: actual legal address and precise shipping/payment terms are not confirmed. Category data may require explicit owner-approved remediation rather than exposing hidden records. Report any such limitation rather than silently changing business data.

Owner decision recorded during implementation: reassign the five known jewellery/pearl products to existing active edelschmuck and Cartier to existing active uhren. Prepare a guarded six-UUID data migration with fixtures; do not apply production data until the separately approved release.
