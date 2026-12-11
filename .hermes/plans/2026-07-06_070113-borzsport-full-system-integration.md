# BorzSport Full System Integration → GalerieDuTemps Implementation Plan

> **Historischer Plan, Status 2026-07-13:** Die nativ sinnvollen Commerce-
> Grundlagen dieses Plans wurden bis Commit `2fed7248` und Migration `106`
> umgesetzt. Diese Datei ist nicht mehr die aktuelle Ausführungsquelle. Reife,
> Verifikation und offene Betriebsabnahme stehen in
> `docs/COMMERCE_IMPLEMENTATION_MATRIX.md`; die Fertigstellung wird über
> `.hermes/plans/2026-07-13_073809-galeriedutemps-completion-masterplan.md`
> gesteuert. Keine weitere Funktionsausweitung, bevor die dortigen P0-Gates grün sind.

> **For Hermes:** Use autonomous-development. Work task-by-task, verify after each block, commit small chunks. Do not deploy, restart, or push without explicit Go.

**Goal:** Integrate the useful BorzSport/Medusa commerce-operator system into GalerieDuTemps while preserving GalerieDuTemps as the host product and design.

**Architecture:** GalerieDuTemps stays Next.js + Postgres/Supabase + existing `/app` operator shell. BorzSport/Medusa is used as a reference system: catalog/inventory/order/promotion workflows are ported as native GalerieDuTemps modules, not embedded as a foreign Medusa UI. Internal sourcing/margin data is stored under `produkte.meta.sourcing` unless a later phase requires first-class tables.

**Tech Stack:** Next.js 16, React 19, TypeScript, PostgreSQL schema `sebo`, existing GalerieDuTemps operator app `/app` and classic admin `/admin`.

---

## Current Context

### BorzSport static analysis without login

Public bundle at `https://admin.borzsport.at/app/assets/index-XurbiVxa.js` shows:

- Medusa Admin shell.
- Standard Medusa admin endpoints:
  - `/admin/products`, `/admin/product-variants`, `/admin/inventory-items`, `/admin/stock-locations`
  - `/admin/orders`, `/admin/draft-orders`, `/admin/customers`
  - `/admin/promotions`, `/admin/campaigns`, `/admin/price-lists`
  - `/admin/sales-channels`, `/admin/regions`, `/admin/shipping-options`, `/admin/payments`
  - `/admin/uploads`, `/admin/users`, `/admin/rbac/...`
- Custom BorzSport route: `/borzsport`.
- Custom BorzSport API: `/admin/borzsport/metrics`.
- Custom dashboard cards:
  - total product views
  - tracked products
  - open/new inquiries
- Custom product widget:
  - `metadata.borzsport`
  - `cost_usd`
  - `margin_percent`
  - `usd_to_eur`
  - `sale_price_eur`
  - `alibaba_url`

### Already integrated in GalerieDuTemps

Commit `975f43b feat(products): add internal sourcing margin fields` added:

- `produkte.meta.sourcing` parser/storage.
- Product editor section `Закупка и маржа`.
- Fields: supplier/source, source URL, EK USD, margin %, USD→EUR, calculated EUR target, notes.
- Verified with:
  - `npx tsc --noEmit`
  - `npm run build`

### Blocker for complete analysis

BorzSport login is required for:

- exact menu hierarchy
- real product forms and metadata structure
- order/inventory configuration
- custom dashboard payload shape of `/admin/borzsport/metrics`
- permissions/RBAC behavior
- export/import workflows
- any hidden custom Medusa plugins not visible in the frontend bundle

---

## Phase 0: Login-Based BorzSport Discovery

**Objective:** Capture the real BorzSport admin workflows before building more.

**Files:**
- Create/update: `.hermes/plans/2026-07-06_070113-borzsport-full-system-integration.md`
- Optional create: `docs/borzsport-admin-analysis.md`

**Steps:**
1. Log into `https://admin.borzsport.at/app` with provided credentials.
2. Visit and screenshot/inspect:
   - `/app/borzsport`
   - `/app/products`
   - product detail page with BorzSport widget
   - product create/edit flow
   - inventory item detail
   - orders/draft orders
   - campaigns/promotions/price lists
   - settings: stock locations, sales channels, regions, shipping/payment providers, users/RBAC
3. In browser console/network, record response shape for `/admin/borzsport/metrics` if accessible.
4. Document feature map:
   - keep / port now
   - adapt later
   - skip because GalerieDuTemps already has better native equivalent

**Verification:** Analysis doc has screenshots/notes for all major BorzSport areas and at least one product detail.

---

## Phase 1: Native GalerieDuTemps Commerce Foundation

**Objective:** Match the valuable Medusa operator concepts natively in GalerieDuTemps.

**Likely files:**
- `src/lib/app-modules.ts`
- `src/components/layout/admin-sidebar.tsx`
- `src/app/app/(modules)/produkte/*`
- `src/app/app/(modules)/bestellungen/*`
- `src/lib/db/produkte.ts`
- `src/lib/db/orders.ts`
- `src/types/produkt.ts`
- `src/types/commerce.ts`

**Tasks:**
1. Add/normalize product lifecycle statuses:
   - draft
   - active
   - teaser
   - reserved
   - sold
   - archived/hidden
2. Add inventory-oriented admin filters:
   - low stock
   - missing image
   - missing price
   - missing sourcing data
   - reserved soon expiring
3. Add an internal product detail panel:
   - sourcing
   - margin
   - inventory/reservation state
   - public visibility
   - quick actions
4. Add product-readiness score visible in product list.
5. Add admin dashboard cards equivalent to BorzSport metrics:
   - product views
   - tracked products
   - open inquiries/leads
   - draft products needing work

**Verification:**
- `npx tsc --noEmit`
- `npm run build`
- manually open `/app/produkte`, `/app/produkte/[id]`, `/app/statistiken` locally if env available.

---

## Phase 2: BorzSport Metrics Equivalent

**Objective:** Build a GalerieDuTemps-native metrics module like `/admin/borzsport/metrics`.

**Likely files:**
- Create: `src/lib/db/operator-metrics.ts`
- Create/modify: `src/app/app/(modules)/statistiken/page.tsx`
- Modify: `src/lib/db/dashboard-v2.ts`
- Optional API: `src/app/api/admin/operator-metrics/route.ts`

**Metrics:**
- total product views
- views by product
- last viewed at
- open inquiries by product
- conversion signals:
  - product view → wishlist
  - product view → cart
  - cart → order
- sourcing completeness:
  - products with source URL
  - products without EK/margin

**Verification:**
- Unit test query mappers with mocked rows.
- Build passes.
- Dashboard renders empty state if DB has no metrics.

---

## Phase 3: Medusa-Like Catalog Operations

**Objective:** Bring practical Medusa product operations into GalerieDuTemps.

**Features:**
1. Bulk product import/export.
2. Product batch edit:
   - category
   - active/hidden/teaser
   - margin
   - tags
   - stock/reserved/sold
3. Product variants decision:
   - GalerieDuTemps mainly sells unique vintage pieces, so do **not** blindly copy Medusa variant complexity.
   - Use variants only if product type needs it later.
4. Source-link workflow:
   - source URL stored internally
   - purchase notes
   - acquisition status: idea / contacted / ordered / received / rejected

**Likely files:**
- `src/app/app/(modules)/produkte/bulk/page.tsx`
- `src/components/produkte/bulk-toolbar.tsx`
- `src/lib/db/produkte.ts`
- optional migration if `meta.sourcing` becomes too limited.

**Verification:**
- Existing product bulk page still works.
- New bulk fields do not affect public catalog.

---

## Phase 4: Orders, Draft Orders, Reservations

**Objective:** Port useful Medusa order/draft-order concepts into GalerieDuTemps.

**Existing GDT already has:**
- orders
- checkout
- reservations
- invoices
- payments
- customer accounts

**Add/Improve:**
1. Admin draft order creation flow inspired by Medusa.
2. Convert lead/inquiry → draft order → order.
3. Reservation workflow integrated with order creation.
4. Better order timeline:
   - created
   - reserved
   - payment pending
   - paid
   - invoice sent
   - shipped/picked up
   - completed/cancelled
5. Quick customer assignment/transfer if applicable.

**Verification:**
- Existing checkout unaffected.
- Order creation tests pass.
- Reservation logic remains race-safe.

---

## Phase 5: Promotions / Price Lists / Campaigns

**Objective:** Decide what from Medusa promotions/campaigns makes sense for GalerieDuTemps.

**Recommended native scope:**
- Keep existing coupons.
- Add campaign dashboard for curated drops:
  - campaign name
  - landing page
  - linked products
  - discount/coupon
  - publish window
  - performance metrics
- Avoid full Medusa price-list complexity unless B2B/reseller pricing really needs it.

**Likely files:**
- `src/app/app/(modules)/coupons/page.tsx`
- `src/app/app/(modules)/landing/*`
- `src/lib/db/landing-pages.ts`
- `src/lib/db/coupons.ts` if exists or create.

**Verification:** Build and coupon validation endpoint still pass.

---

## Phase 6: Settings, Roles, Operational Polish

**Objective:** Match useful Medusa admin-operating controls without overbuilding.

**Features:**
- Admin users/roles review.
- Stock location model review: for GalerieDuTemps likely simple `location` or `warehouse/salon/private` field is enough.
- Sales channels mapping:
  - public website
  - Telegram mini app
  - Instagram
  - B2B/studio
- Payment/shipping settings surface.

**Verification:** Settings pages load and public site unaffected.

---

## Risk Rules

- Do not replace GalerieDuTemps UI with Medusa UI.
- Do not introduce Medusa as runtime dependency unless explicitly approved.
- Do not deploy/restart/push without explicit Go.
- Keep all BorzSport-derived internal fields private; never expose source URLs/EK/margins publicly.
- Prefer additive fields and feature sections over schema rewrites.

---

## Immediate Next Step

Need BorzSport login credentials to complete Phase 0. After login analysis, update this plan with exact screenshots/payloads and then continue implementation in small commits.
