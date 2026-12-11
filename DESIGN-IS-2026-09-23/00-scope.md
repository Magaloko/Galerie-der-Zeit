# Audit scope

## Audited surface

- Galerie du Temps internal product editor inside the Telegram Mini App.
- User-provided production screenshot: `1-48501.jpg`, 591×1280, captured in Telegram dark mode.
- Primary implementation:
  - `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx`
  - `src/app/(telegram)/tg/admin/produkte/[id]/page.tsx`
  - `src/app/(telegram)/tg/admin/produkte/[id]/instagram-panel.tsx`
  - `src/app/(telegram)/layout.tsx`
  - `src/app/(telegram)/telegram-chrome.tsx`
  - `src/app/(telegram)/tg/tab-bar.tsx`
  - `src/app/globals.css`
- Production URL was sampled read-only for common-shell weight and response timing: `https://galerie.apps.dadakaev.tech`.

## Primary user and task

The primary user is a Galerie du Temps employee/admin working on a phone inside Telegram. The primary task is to create or edit a product, add photos, enter the essential commercial data, understand whether it is ready, and save or publish it confidently.

## Constraints

- Preserve the Galerie du Temps cobalt/coral identity, not necessarily the current form layout.
- Next.js 16, React 19, Telegram Web App, mobile-first touch interaction.
- Must work in Telegram light and dark themes without mixed token sources.
- WCAG AA contrast for normal text; accessible names and selected states; practical 44×44 px touch targets.
- The Mini App must not lead employees into the normal web-admin area.
- Internal usability is the immediate goal; no public-shop redesign in this audit.

## References and limits

- No competitor or reference design was supplied. Native mobile editor/settings conventions are an inferred interaction reference only.
- No authenticated production DOM, screen-reader session, or Telegram WebView performance trace was available. Visual facts come from the screenshot and code; common-shell weight comes from read-only production requests.

