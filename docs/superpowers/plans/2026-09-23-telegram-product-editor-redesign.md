# Telegram Product Editor Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a readable, mobile-first Telegram product editor with complete atomic save/publish behavior and accessible persistent actions.

**Architecture:** Keep the existing authenticated Server Component data boundary and server actions. Split pure editor payload/state logic into a testable module, restyle the Client Component with Telegram-derived semantic tokens, hide global navigation on focused editor routes, and move Instagram association to a secondary route.

**Tech Stack:** Next.js 16.2.6 App Router, React 19, TypeScript, Tailwind CSS 4, Vitest, Testing Library, Telegram Web App SDK.

**Spec:** `docs/superpowers/specs/2026-09-23-telegram-product-editor-redesign.md`

## Global Constraints

- Preserve Galerie du Temps cobalt/coral identity and existing data model.
- Keep all employee-facing copy in Russian except established brand names.
- Use Telegram semantic variables as the primary Mini App color source in both light and dark modes.
- Normal text must meet WCAG AA contrast; interactive touch targets must be at least 44×44 CSS px.
- Save, Publish, and Hide must persist the complete editable state through the existing authorized server action.
- Do not change the public catalog, checkout, normal web admin, VIP flow, or database schema.
- Do not push to `main` or deploy without separate explicit user approval.

---

### Task 1: Complete product-update model

**Files:**
- Create: `src/app/(telegram)/tg/admin/produkte/[id]/editor-model.ts`
- Create: `src/lib/__tests__/telegram-product-editor-model.test.ts`
- Modify: `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx`

**Interfaces:**
- Produces: exported `ProduktEditorData`, `ProduktEditorVisibility`, `buildProduktUpdate(data, visibility?)`, and `publicationMissing(data, imageCount)`.
- Consumes: existing `ProduktUpdateInput` shape accepted by `produktVollEditAction`.

- [ ] Write failing tests asserting that Save, Publish, and Hide payloads retain name, both prices, currency, both descriptions, category, condition, era, material, origin, stock, featured, tags, and correct visibility fields.
- [ ] Run `npm test -- src/lib/__tests__/telegram-product-editor-model.test.ts` and confirm failure because the module does not exist.
- [ ] Implement the pure typed model and replace the partial `stripForPublish` logic.
- [ ] Re-run the focused test and confirm all cases pass.
- [ ] Commit the model and test as `fix(telegram): preserve all product edits on publish`.

### Task 2: Telegram semantic editor theme

**Files:**
- Modify: `src/app/(telegram)/layout.tsx`
- Modify: `src/app/globals.css`
- Create: `src/lib/__tests__/telegram-editor-theme.test.tsx`

**Interfaces:**
- Produces semantic CSS variables `--tg-app-bg`, `--tg-app-surface`, `--tg-app-control`, `--tg-app-text`, `--tg-app-hint`, `--tg-app-border`, and reusable `.tg-editor-*` classes.
- Consumes Telegram SDK CSS variables with brand-token fallbacks.

- [ ] Write a failing source/render test proving editor controls use semantic surface and foreground variables rather than the mixed `--color-bone`/`--tg-theme-text-color` pair.
- [ ] Run the focused test and confirm it fails on the existing mixed tokens.
- [ ] Add semantic variables at the Telegram layout boundary and accessible editor classes for cards, labels, controls, chips, feedback, and action dock.
- [ ] Re-run the focused test and confirm it passes.
- [ ] Commit as `design(telegram): add coherent mini app editor theme`.

### Task 3: Mobile product editor flow

**Files:**
- Modify: `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx`
- Modify: `src/app/(telegram)/tg/admin/produkte/[id]/page.tsx`
- Create: `src/lib/__tests__/telegram-product-editor-client.test.tsx`

**Interfaces:**
- Consumes `buildProduktUpdate` and `publicationMissing` from Task 1 and theme classes from Task 2.
- Produces the focused editor UI, persistent action dock, accessible controls, and live feedback.

- [ ] Write failing component tests for visible readiness, labeled name, text-labeled Save/Publish, complete current-state publish payload, `aria-pressed` chips, accessible image actions, and delete confirmation.
- [ ] Run the focused component test and confirm the expected accessibility/behavior failures.
- [ ] Reorganize the editor into status/readiness, photo, essentials, optional-details, and fixed action regions; remove the duplicate in-page back link.
- [ ] Make Save/Publish/Hide action-specific, complete-state, result-checked operations; add live feedback and dirty baseline tracking.
- [ ] Raise touch targets, add labels/ARIA, and change empty photo state to a full-width mobile upload card.
- [ ] Re-run model and component tests and confirm they pass.
- [ ] Commit as `design(telegram): rebuild product editor for mobile`.

### Task 4: Focused navigation and dirty-exit protection

**Files:**
- Modify: `src/app/(telegram)/tg/tab-bar.tsx`
- Modify: `src/app/(telegram)/telegram-chrome.tsx`
- Modify: `src/lib/__tests__/telegram-chrome.test.tsx`
- Create: `src/lib/__tests__/telegram-tab-bar.test.tsx`

**Interfaces:**
- Editor communicates dirty state via `document.documentElement.dataset.editorDirty`.
- TelegramChrome consumes that flag and calls `WebApp.showConfirm(message, callback)` or `window.confirm` before native back navigation.

- [ ] Write failing tests that the tab bar renders nothing on `/tg/admin/produkte/:id` and that native back asks before leaving a dirty editor.
- [ ] Run both focused tests and confirm the failures reflect current behavior.
- [ ] Hide the tab bar on product editor and Instagram subroutes; add dirty-state confirmation to TelegramChrome without changing other routes.
- [ ] Add editor mount/change cleanup for dataset and browser `beforeunload` protection.
- [ ] Re-run both tests and confirm they pass.
- [ ] Commit as `fix(telegram): protect focused product editing`.

### Task 5: Separate Instagram association route

**Files:**
- Create: `src/app/(telegram)/tg/admin/produkte/[id]/instagram/page.tsx`
- Modify: `src/app/(telegram)/tg/admin/produkte/[id]/page.tsx`
- Modify: `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx`
- Modify: `src/app/(telegram)/tg/admin/produkte/[id]/instagram-panel.tsx`
- Create: `src/lib/__tests__/telegram-product-instagram-route.test.tsx`

**Interfaces:**
- New route renders the existing `ProduktInstagramPanel` after its own authorization and data fetch.
- Main editor links to the new route but no longer queries or serializes the Instagram archive.

- [ ] Write a failing route/source test proving the main editor page does not fetch Instagram data and the secondary route does.
- [ ] Run the focused test and confirm it fails with the current same-page panel.
- [ ] Move the server fetch/panel render to the secondary route and add a clear optional-details link.
- [ ] Align panel surfaces, controls, labels, and feedback with semantic Telegram editor styles.
- [ ] Re-run the focused test and confirm it passes.
- [ ] Commit as `refactor(telegram): separate product instagram workflow`.

### Task 6: Full verification and visual acceptance

**Files:**
- Modify if needed: files from Tasks 1–5 only.
- Update before any approved push: `PROJECT_STATE.md`.

**Interfaces:**
- No new interfaces; this task verifies the integrated result.

- [ ] Run focused editor tests and fix only redesign regressions.
- [ ] Run `npx tsc --noEmit` and resolve all new type errors.
- [ ] Run `npm test` and compare failures with the unchanged baseline if any.
- [ ] Run `npm run lint -- --quiet` and resolve all new errors.
- [ ] Run `npm run build` and confirm exit code 0.
- [ ] Run `git diff --check` and inspect `git diff --stat` plus the full scoped diff.
- [ ] Start or use a local production build and visually inspect a 390–430 px viewport in both light and dark Telegram variable sets: text readable, action dock visible, no overlap, no horizontal overflow.
- [ ] Report verification results and request explicit approval before updating `PROJECT_STATE.md`, pushing `main`, or deploying.

