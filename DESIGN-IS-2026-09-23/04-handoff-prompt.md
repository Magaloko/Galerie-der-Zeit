```text
/make-plan Redesign Galerie du Temps Telegram Mini App product editor. Current design failed audit at 10/30 with critical gaps in principles #2 useful, #3 aesthetic, #4 understandable, #5 unobtrusive, #6 honest, #8 thorough, #9 environmentally friendly, and #10 as little design as possible.

Verdict paragraph (quoted from 03-verdict.md):
> The Telegram product editor requires a scoped redesign, not another contrast patch: it scores **10/30**, and the load-bearing principle “understandable” scores **0** because the primary action is absent from the initial task view and key controls are not self-explanatory.

Why redesign and not refine: The total is below 20 and the load-bearing understandable principle scored 0; restyling the existing one-page form would preserve the broken task structure.

Preserve from current design:
- Galerie du Temps cobalt/coral identity and display typography (`src/app/globals.css:40`).
- Explicit publication-readiness rules and plain-language missing-item checklist (`src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:138`).
- Multi-image upload progress and deterministic first-image behavior (`src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:82`).

Discard:
- One uninterrupted desktop-style form with the primary actions after all sections. Evidence: `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:148` and `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:326`. Caused failure on principles #2 and #4.
- Mixed brand-surface and Telegram-foreground token pairing. Evidence: `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:375` and `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:401`. Caused failure on principles #3 and #9.
- Competing duplicate navigation and same-page secondary Instagram workflow. Evidence: `src/app/(telegram)/tg/admin/produkte/[id]/page.tsx:44`, `src/app/(telegram)/tg/admin/produkte/[id]/page.tsx:72`, and `src/app/(telegram)/tg/tab-bar.tsx:123`. Caused failure on principles #5 and #10.
- Partial-field Publish behavior. Evidence: `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:343` and `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:354`. Caused failure on principle #6.

Top 3–5 moves from the audit (verbatim):
1. **Principles #2 and #4 — Useful and understandable:** Replace the exhaustive page with a mobile editing flow that puts photo, name, price, stock, and readiness first; keep one clearly labeled Save/Publish action persistently reachable; hide the global tab bar while editing. Evidence: `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:138`, `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:326`, `src/app/(telegram)/tg/tab-bar.tsx:123`.
2. **Principles #3 and #9 — Aesthetic and resource-conscious:** Use one semantic Telegram-aware surface/text token system for every control, with explicit light/dark pairs and WCAG AA contrast; remove the mixed `--color-bone` plus `--tg-theme-text-color` pairing. Evidence: `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:375`, `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:401`, `src/app/globals.css:135`.
3. **Principle #6 — Honest:** Make Save/Publish one atomic operation that persists the complete editor state before changing visibility; handle unpublish failure and protect destructive or dirty-state exits. Evidence: `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:59`, `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:338`, `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:343`.
4. **Principle #8 — Thorough:** Give every field and icon action an accessible name, expose chip selection semantically, announce validation/results, preserve visible focus, and raise touch targets to at least 44×44 px. Evidence: `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:164`, `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:180`, `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:363`.
5. **Principles #5 and #10 — Unobtrusive and minimal:** Remove the duplicate in-page back link, move Instagram association to a secondary screen, and collapse optional metadata until requested so the product remains the visual focus. Evidence: `src/app/(telegram)/tg/admin/produkte/[id]/page.tsx:44`, `src/app/(telegram)/tg/admin/produkte/[id]/page.tsx:72`, `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:268`.

Redesign principles in priority order:
1. Principle #4 — Understandable: a first-time employee sees the current status and the next primary action without scrolling or interpreting an icon.
2. Principle #2 — Useful: the common create/edit/publish path needs only essential fields; advanced data remains available without blocking the flow.
3. Principle #6 — Honest: every visible save, publish, hide, and delete action accurately describes and confirms what the server persisted.

Deliverables for the plan:
- New information architecture, not derived from the old long-form sequence.
- New primary flow with a labeled low-fi wireframe and side-by-side comparison to the current screen.
- Central semantic Mini App tokens for background, surface, field, text, muted text, border, primary, destructive, success, focus, and disabled states in light/dark modes.
- States checklist covering empty, loading, error, success, focus, disabled, offline/retry, unsaved changes, and publish blockers.
- Accessibility specification for names, selection semantics, live regions, focus order, contrast, and 44×44 px touch targets.
- Migration path for current drafts and existing editor routes.
- Cutover criteria: atomic persistence tests pass; light/dark screenshots pass contrast; employee can edit and publish without hidden steps; old editor is removed rather than kept indefinitely.

Out of scope:
- Public customer catalog redesign.
- Normal web-admin redesign.
- Checkout, orders, CRM, VIP feed, or Telegram community/channel workflows.
- Database-schema expansion unless required for atomic save/publish correctness.

Anti-patterns to guard against:
- Porting the old structure under new styling.
- Keeping both editors behind a flag indefinitely.
- Redesigning to follow a trend rather than the principles above.
- Treating the Preserve list as optional.
```
