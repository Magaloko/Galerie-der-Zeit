# Mobile purchase flow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Make product actions, photos and checkout understandable and reachable on phones.
**Architecture:** Extend existing gallery and product components, share product operations between native Telegram and visible buttons; retain existing APIs and eligibility rules.
**Tech Stack:** Next16/React19/TypeScript/Tailwind/Vitest.
**Spec:** docs/superpowers/specs/2026-11-12-mobile-purchase-flow.md

## Global Constraints
- No new payment/stock logic, no product/data mutation or live invoices in testing, no migration or deploy without owner Go.
- Existing themes, Hero and product/context routes retained; no invented shipping costs or times.
- All controls44px, no overflow on320/390/1440px; test unavailable and inquiry-only paths.

## Review Focus
- Reserved/sold/zero-stock/teaser items must never add to cart or expose hidden prices.
- Visible/native product/cart actions share guards; rapid taps cannot produce duplicate invoices.
- Gallery supports2/3/8 photos and full-image viewing without losing theme or focus.
- Contact/reserve links preserve product context and never claim a completed reservation.
- Failed checkout can retry, successful request preserves cart and gives feedback.

### Task1: Telegram purchase and checkout actions
Files: tg/produkt/[slug]/product-client.tsx, tg/produkt/[slug]/page.tsx, tg/cart/cart-client.tsx; tests mobile-purchase-client.test.tsx.
- [x] Write behavior tests for visible/native shared actions, unavailable/teaser states and checkout guard/errors/success; observe RED.
- [x] Add visible actions early in product page, share handlers with MainButton and preserve listener cleanup; explicitly pass inquiry-only mode for teasers.
- [x] Share checkout callback with visible action, status/error feedback, no cart clear before payment; run GREEN.

### Task2: Gallery, delivery and website action hierarchy
Files: image-gallery.tsx, new product-delivery-note.tsx, public katalog/[slug]/page.tsx, produkt-detail-sidebar.tsx, Telegram detailpage; tests product-gallery.test.tsx and product-purchase-render.test.tsx.
- [x] Cover compact gallery selection/enlargement, website eligibility and product context with behavioral tests before modifying.
- [x] Extend existing gallery with compact layout; add focusable image open controls and swipe counter, retain normal web layout.
- [x] Add factual shared delivery note, web primary cart/reservation action immediately after gallery and ahead of desktop contacts; Telegram basics before story and action labels readable.
- [x] Run targeted tests, TypeScript/scoped lint and real-component browser preview in both themes/phone widths.

### Task3: Review and delivery
- [x] Independent final read-only review, resolve findings and verify changes.
- [x] Update PROJECT_STATE and verification report; commit/push feature branch, create PR. Full CI pending is reported accurately. No merge/deploy.

## Execution ledger
- Ruling: apply the accepted next-step recommendation to product/checkout flow, not all five longer-term roadmap items. Existing stack and APIs retained.

- Verification:49 targeted tests, TSC/scoped lint/diff clean;15 product browser cases plus mocked checkout. Review scroll feedback fixed and confirmed. PR publication is source delivery only; no production merge/deploy.
