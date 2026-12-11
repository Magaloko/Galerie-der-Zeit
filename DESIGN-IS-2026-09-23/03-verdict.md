# Verdict: REDESIGN

The Telegram product editor requires a scoped redesign, not another contrast patch: it scores **10/30**, and the load-bearing principle “understandable” scores **0** because the primary action is absent from the initial task view and key controls are not self-explanatory.

## Highest-leverage moves

1. **Principles #2 and #4 — Useful and understandable:** Replace the exhaustive page with a mobile editing flow that puts photo, name, price, stock, and readiness first; keep one clearly labeled Save/Publish action persistently reachable; hide the global tab bar while editing. Evidence: `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:138`, `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:326`, `src/app/(telegram)/tg/tab-bar.tsx:123`.
2. **Principles #3 and #9 — Aesthetic and resource-conscious:** Use one semantic Telegram-aware surface/text token system for every control, with explicit light/dark pairs and WCAG AA contrast; remove the mixed `--color-bone` plus `--tg-theme-text-color` pairing. Evidence: `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:375`, `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:401`, `src/app/globals.css:135`.
3. **Principle #6 — Honest:** Make Save/Publish one atomic operation that persists the complete editor state before changing visibility; handle unpublish failure and protect destructive or dirty-state exits. Evidence: `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:59`, `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:338`, `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:343`.
4. **Principle #8 — Thorough:** Give every field and icon action an accessible name, expose chip selection semantically, announce validation/results, preserve visible focus, and raise touch targets to at least 44×44 px. Evidence: `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:164`, `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:180`, `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:363`.
5. **Principles #5 and #10 — Unobtrusive and minimal:** Remove the duplicate in-page back link, move Instagram association to a secondary screen, and collapse optional metadata until requested so the product remains the visual focus. Evidence: `src/app/(telegram)/tg/admin/produkte/[id]/page.tsx:44`, `src/app/(telegram)/tg/admin/produkte/[id]/page.tsx:72`, `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:268`.

## Preserve

- Galerie du Temps cobalt/coral identity and display typography (`src/app/globals.css:40`).
- The explicit publication-readiness rules and plain-language missing-item checklist (`src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:138`).
- Multi-image upload progress and deterministic first-image behavior (`src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:82`).

