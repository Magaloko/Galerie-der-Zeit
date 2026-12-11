# Available items section

The owner requests a named «Доступные» section. Provide explicit website and mini-app entries backed by the existing public inventory, with active reservations excluded. No new stock, price or manual availability state. Preserve the existing complete public catalogue and all product URLs.

1. Add optional `nur_verfuegbar` to the existing catalogue query. Its count and rows must use the same condition: no active reservation, plus all existing public visibility/stock conditions. Regression-test active/expired reservations and other public/private states against isolated PostgreSQL.
2. Website: `/dostupnye` is a permanent entry redirect to `/katalog?available=1`; keep `/katalog` as canonical to consolidate filtered listings. Make the heading, empty state and controls show the section name and retain the filter through search, categories, sorting and pagination. Add entries to main/header/footer/home navigation and Instagram archive.
3. Mini-app: `/tg/dostupnye` redirects to `/tg?available=1`; add a visible section switch, retain the parameter on filter actions, display the section heading, and suppress unrelated novelty/archive strips while this filtered view is active. Keep selected light/dark theme behavior.
4. Run targeted query/rendering tests, TypeScript/lint, isolated mobile/desktop checks and independent review. Record PROJECT_STATE and create a feature PR; no production mutation or deployment without a separate Go.
