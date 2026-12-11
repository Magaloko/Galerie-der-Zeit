# Equal product cards preview

Owner accepted the proposed visual approach: identical photo ratio4:5; full category and product name with wrapping; one card height per grid/strip determined by its tallest content; prices aligned at bottom. No truncation or font shrinking. Scope: homepage selection and shared website cards/grids (catalogue/available/category/brand/favorites/landing/related) and Telegram catalogue plus novelty strip. Preserve links, prices, stock/status behavior and themes. No production publication in this preview task.

- [x] Website: stretch flex-column cards, retain non-shrinking4:5 image, stack full category/name above bottom price; equal implicit grid rows in every direct consumer.
- [x] Telegram: same structure for MiniCard; novelty row uses equal-height CSS Grid columns and shows full category/name.
- [x] Verify actual components/CSS at320/390/590/1440px light/dark with short/long/unbroken names, long category, missing category/footer and sale prices. All cards within each layout have equal dimensions; every category/name text line visible, no overflow and price baselines aligned.
- [x] Run TypeScript/scoped lint and existing relevant regressions; no implementation-mirroring unit tests for this reversible styling change. Independent source review; save preview screenshots, PROJECT_STATE and PR. No main merge/deploy.
