# Telegram Product Editor Redesign

## Goal

Replace the current long, mixed-theme Telegram product form with a focused mobile editor that lets an employee understand product readiness, edit essential data, and save or publish without hidden steps or data loss.

## Approved direction

The redesign follows the audit in `DESIGN-IS-2026-09-23/`. It is scoped to the Telegram admin product editor. The public catalog, checkout, normal web admin, VIP flow, and database schema remain unchanged.

## Information architecture

The screen is organized around the employee's task rather than database field groups:

1. Compact status header: draft/published state and article code.
2. Readiness card: missing publication requirements, visible immediately.
3. Photo card: large, full-width empty state; compact gallery after upload.
4. Essential product card: labeled name, price, currency, stock, and condition.
5. Collapsible optional details: descriptions, category and historical/material metadata, storefront recommendation.
6. Persistent bottom action dock: explicit text buttons for Save and Publish/Hide, plus visible success/error feedback.

The global Mini App tab bar and duplicate in-page back link are hidden on the focused editor route. Telegram's native BackButton remains.

Instagram post association moves to its own secondary route linked from optional details. The main editor no longer loads the complete Instagram archive.

## Theme and visual system

Every Telegram editor surface uses a single semantic token set derived directly from Telegram variables:

- background: `--tg-app-bg`
- raised/card surface: `--tg-app-surface`
- control surface: `--tg-app-control`
- primary text: `--tg-app-text`
- secondary text: `--tg-app-hint`
- border: `--tg-app-border`
- accent: existing Galerie coral
- accent foreground: dark ink, not white

Brand fallbacks apply only when Telegram variables are absent. Controls never combine a light-only surface with Telegram's dark-mode foreground. Cards and controls use existing app-radius tokens. Normal labels use at least 12 px; field text uses at least 16 px to avoid mobile zoom and improve legibility.

## Persistence and honesty

One payload builder produces the complete editable product state. Save, Publish, and Hide all call the same full-update server action with only the desired visibility override. Therefore Publish cannot omit stock, condition, descriptions, attributes, tags, or featured state.

Action failure leaves local visibility unchanged and produces a persistent, announced error until the next action. Success updates the local baseline so the editor is no longer dirty.

Delete-photo requires confirmation. Unsaved changes register a browser unload guard; Telegram's native BackButton uses Telegram `showConfirm` when available and browser confirmation as fallback.

## Accessibility and interaction

- Every field has a visible and programmatic label.
- Chip controls expose `aria-pressed` and use at least 44 px touch height.
- Icon-only image actions have accessible names and 44 px targets.
- Feedback uses `role="status"` or `role="alert"` with an aria-live region.
- Focus-visible is retained on all inputs, including product name.
- Publish blockers are visible beside the disabled action and in the readiness card.
- Loading and disabled states are visually distinguishable and action-specific.

## Error handling

- Save, Publish, and Hide display the server error and do not imply success.
- Upload reports partial success and failure with live feedback.
- Photo deletion confirmation is cancelable.
- The action dock remains visible while errors are shown.
- Missing required fields prevent Publish but never prevent saving a draft.

## Testing

- Pure payload-builder tests prove Save/Publish/Hide include every editable field.
- Component tests prove primary actions are labeled, readiness appears early, title has an accessible name, chips expose selected state, and publish sends the complete current state.
- Navigation tests prove the global tab bar is absent on editor and Instagram subroutes.
- TelegramChrome tests prove dirty-editor back navigation asks for confirmation.
- TypeScript, focused Vitest, full test suite, lint, build, and a mobile visual check are required before deployment.

## Deployment boundary

Implementation may be committed locally. No push to `main` and therefore no Coolify deployment occurs without a separate explicit user approval after verification.

