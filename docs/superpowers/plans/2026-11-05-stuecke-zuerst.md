# Stücke zuerst Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Replace the overloaded public home page with the approved four-piece discovery experience.

**Architecture:** A dedicated server-rendered discovery component owns the home-specific compact header, product grid and legal footer, leaving shared commerce layouts unchanged. A dedicated request-fresh public query selects four available photographed products, preferring featured items. Home explicitly awaits the incoming request for CSP nonce hydration and preserves role-aware account routing. It no longer reads the landing-builder override, whose saved content and other landing pages remain intact.

**Tech Stack:** Existing Next.js 16.2.6, React 19, CSS Modules, PostgreSQL, Vitest and Testing Library.

**Spec:** `docs/superpowers/specs/2026-11-05-stuecke-zuerst-design.md`

## Global Constraints

- Four products, two columns on mobile, real product links and prices; no static demo inventory.
- Only active, published, visible, stocked, unsold, unreserved products with usable photos; featured first, remaining stock as fallback.
- Preserve existing language selection behavior; provide Russian, Kazakh and English copy with German falling back to Russian as existing dictionaries do.
- No migrations, product edits, messages, checkout changes or live deployment.
- Reuse the sole VPS checkout on a feature branch, as user previously requested removal of extra copies.

## Review Focus

- Sold, reserved, hidden, teaser and unpublished products must never be promoted with a visible price.
- Fewer than four products, empty inventory and query failure must remain understandable with usable navigation and contact.
- Long names, prices and legal labels must fit 320 px without overlap; imagery must not crop the object.
- A configured home landing override must not silently hide the approved experience or have its content deleted.
- Product and contact navigation, cookie controls and legal access must work without requiring menu JavaScript.

### Task 1: Available home inventory

**Files:** Modify `src/lib/db/produkte-public.ts`; test `src/lib/__tests__/db-produkte.test.ts`.

**Interfaces:** Produces `startseitenProdukte(): Promise<ProduktListItem[]>`; consumes the existing query pool without cross-request caching. Fixed maximum four, featured first, newest publication then id for stable ordering. Supported image URLs follow the configured Next image origins/paths before selecting a fallback and applying the four-item limit.

- [x] Add integration tests using the real disposable PostgreSQL fixture: preferred plus fallback products return in order; sold, reserved, hidden, teaser, unpublished, inactive, empty-stock and blank-photo entries are excluded; expired reservations remain eligible; empty inventory returns an empty array.
- [x] Run `npm run test:db -- src/lib/__tests__/db-produkte.test.ts`; observe expected failure before implementation.
- [x] Implement the fresh home-specific query without changing catalogue/Telegram query behavior. Validate supported photo origins/paths and use gallery photos if the legacy reference is unusable.
- [x] Run the same integration tests and verify they pass.

### Task 2: Discovery home

**Files:** Replace `src/app/page.tsx`; create `src/components/home/discovery-home.tsx`, `src/components/home/discovery-home.module.css`, `src/components/home/discovery-copy.ts`; create `src/lib/__tests__/discovery-home.test.tsx`.

**Interfaces:** `DiscoveryHome({products, locale, unavailable?})` consumes `ProduktListItem[]` and `Locale`. The page calls `startseitenProdukte`, distinguishes query failure from empty stock, and retains the actual `CookieBanner`.

- [x] Add tests for product links/photos/prices, fewer than four, empty stock, failure, locale copy and essential navigation. Test the async page with only its external data boundaries stubbed so configured landing content cannot replace the experience.
- [x] Run `npm test -- src/lib/__tests__/discovery-home.test.tsx`; observe expected failure.
- [x] Implement compact server-rendered home: brand/Almaty, accessible native menu, short heading, square uncropped imagery, name/price grid, catalogue CTA, contact and compact legal footer. Use existing design variables and no reveal animations or floating sales prompts. Preserve cookie controls.
- [x] Verify tests, full `npm run test:db`, TypeScript, scoped ESLint and production build. Render real component markup with compiled styles and inspect mobile 320/390 and desktop layouts, light/dark and keyboard menu behavior.
- [x] Review the complete branch with a fresh reviewer, fix important findings, document the result in `PROJECT_STATE.md`, and commit the reviewable implementation plus approved spec and this plan. Do not merge or deploy.
