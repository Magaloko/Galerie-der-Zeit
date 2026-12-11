# Kazakhstan SEO foundation — prepared

The owner confirmed the business currently has Instagram and the online storefront. Public copy therefore describes online ordering and Kazakhstan delivery, primarily dispatched from Austria as previously confirmed. No physical Almaty shop, fictional visiting hours, universal restoration/authenticity claims, or hardcoded payment-provider promises are introduced. Existing logo hero remains unchanged. Contact links, ordering and return-policy navigation remain available. A delivery/payment explainer states that exact costs, timing and terms must be clarified before confirmation; no invented tariffs or deadlines.

## Public discovery

The read-only live audit found33 sitemap URLs,8 product404s,6 available products and6 genuinely empty active categories. Sitemap now uses the public visibility conditions (active, published, in stock, not sold/hidden), excludes empty categories, includes /dostavka and shares the normalized site URL with robots/canonical/JSON-LD. Empty categories remain accessible but are noindex/follow and absent from discovery navigation. Inactive category metadata is masked in public catalogue, detail, brand and landing-product consumers without hiding otherwise public products.

The six live products belong to inactive category6/schmuck. No category was activated, reassigned or changed in production. The owner approved5 jewellery/pearl pieces→active category10/edelschmuck and Cartier→11/uhren. Guarded migration127 is prepared for the release; it does not activate categories or overwrite an unexpected new assignment. category-proposal.json records the decision. No production data has been changed.

## Truthful search and Instagram links

Global structured data is OnlineStore with Kazakhstan areaServed, existing contact/social links and real logo, no physical address from legacy settings. Legacy invoice/legal fields in the DB are untouched. Known template street is withheld in public seller details, which explicitly indicate that complete details still need confirmation. This is not a legal-compliance certification; the owner must provide actual seller details and verify applicable order/return terms.

The root no longer advertises nonexistent EN/DE URL versions; WebSite declares the actual Russian content. Kazakh URL/content rollout and Search Console/Yandex setup remain a later phase. Manufacturer brand is omitted when unknown, rather than incorrectly assigning Galerie du Temps. Product metadata has a factual nonempty fallback and product-specific share configuration; standalone old caption prices are excluded from metadata summaries, while stored product descriptions/prices are untouched. Existing custom SEO titles are preserved and still need editorial review where they contain keyword lists.

Instagram previews keep their dialogs and gain visible ordinary named product anchors before any interaction. Public archive/product-post/brand queries keep posts but redact unavailable linked-product identifiers, slugs, names and images. No Instagram API connection, publishing or bot/customer message was performed.

## Verification

61 distinct targeted tests across10 files passed over the initial combined run and focused reruns after review fixes. These include real PostgreSQL visibility fixtures, the existing19-test product DB suite, actual catalogue/header/category/Instagram rendering, normalized schema URLs and product metadata. PostgreSQL ran only in an owned disposable container and databases via a localhost-only tunnel. RED failures were observed before visibility/schema corrections. TypeScript and scoped lint passed; three existing archive static-component/unused-disable warnings and existing unused-disable warnings in DB files were not expanded.

18 isolated browser cases exercised actual home/contact/delivery/about/seller-details/Instagram components and generated project CSS at320/390/1440px. No page errors or horizontal overflow; no template address/Almaty visit claims, delivery/contact anchors usable, original hero logo layers present, initial Instagram product links and preview dialog open/close verified. Framework, database and external boundaries were fixtures; screenshots include placeholder contacts and are not live acceptance. Hero first-check incorrectly looked for img elements instead of its existing CSS logo layers; corrected harness assertions passed. A preexisting320px footer-word overflow was corrected with word wrapping.

Independent review found two consistency gaps (brand/landing inactive-category labels and schema host normalization); both reproduced and fixed, focused review then found no important remaining issue. No heavy local Next build due prior Windows freeze. Full production build/test/migration CI will run on PR. No production data, account, storage, messages or deploy changed. Publishing to main/Coolify requires a separate owner Go.

## Approved category assignment

The owner explicitly selected five jewellery/pearl items→existing active edelschmuck and Cartier→existing active uhren. Migration127 limits updates to the six audited UUIDs and only changes kategorie_id. It locks categories in the established admin order and matching product rows, requires active target categories and the unchanged inactive schmuck source, preserves already-correct rows, and rolls the entire statement back on conflicts. Fresh databases without these products require no corresponding categories. No category is activated; prices, stock, media, publication and channel-sync state are unchanged. Production application remains part of a separately approved release, with backup/restore and before/after verification required.

Seven real PostgreSQL migration scenarios passed after reproducing the failure: exact5+1 mapping with all other product/category data unchanged, repeat/already-correct behavior, empty/fresh no-op, and four atomic rollback guards (unexpected current assignment, missing/inactive target, activated source). Independent SQL review found no important issue. The isolated fixtures, tunnels and preview server are removed after final verification.
