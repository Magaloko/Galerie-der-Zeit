# Telegram customer UX — original donor plan

> Historical source record from the older donor working copy. Its inventory and counts describe that work, not current origin/main7048774. Current role-scoped commands, Russian admin menu and `/tg/wunschliste` Mini App are retained; no admin menu or global command definitions are imported by consolidation. Current behavior/evidence: `development-consolidation-20261103.md`.

## Source-backed inventory

- `webhook/[secret]/route.ts`: `/start` sends a hero + long welcome, leads with opening the Mini App and promises Wednesday arrivals/certificates. Public and linked menus are private functions in this shared route. Linked menu lacks curator contact. Start, catalogue, contact and fallback copy require route edits; **not edited in this task**.
- `/katalog` only offers application/browser/category/journal links. There is **no chat product search or AI adviser** in the dispatcher. `/neu` is the actual chat discovery path: six recent public items, each opening its product in `/tg/produkt/:slug` (`rich-messages.ts`). Search exists in Mini App `tg/catalog-client.tsx`, not bot chat.
- Free text becomes an enquiry/lead and is acknowledged; contact tells users to write here. This supports human advice, not automated recommendations.
- Product Mini App (`tg/produkt/[slug]/page.tsx`) already links back to `/tg` and provides product-scoped «Спросить куратора» and reservation enquiry links to `/tg/kontakt`. Preserve those real flows; chat arrival buttons lead there.
- `bot-menu.ts`: public command list mixes customer and admin operations; public help describes technical Mini-App/account binding rather than discovery. Linked help omits home/shop. `customer-commands.ts` duplicates help with different content; wishlist promises an unspecified future bot version.
- Customer order/status/wishlist responses often have bare URLs or syntax guidance without navigation. New-arrival response lacks home/contact; only first six items get buttons even if caller passes more.
- `admin-bot-menu.ts`: German labels in an otherwise Russian bot. Existing report/draft callbacks and admin pages are real; no need to invent actions.
- `ordersRichMessage`/`neuheitenRichMessage`: rich and HTML fallback share a keyboard; improve both without touching the transport or sales reports.

## Implementation (authorized locally)

1. Add regression tests first for compact honest discovery/help, Russian admin labels and usable customer response navigation.
2. Keep existing commands/URLs/callback contracts. Remove admin-only commands from the global customer list (admin `/help` and admin menu continue to expose them). Describe search as catalogue search and advice as writing to a human curator. Reuse linked help instead of duplicating it.
3. Add existing `menu`/`contact` callbacks to customer help/order/status/wishlist and arrival keyboards; add direct order-detail links. Keep six arrival items aligned with six product buttons; no invented chat search callback.
4. Run focused offline tests, scoped lint and TypeScript; report blockers separately. No API calls, real messages, polling, production DB access, build/deploy/restart/push.

## Deferred route patch proposal (not applied)

- Extract public/linked keyboards from the shared webhook; expose recent arrivals through an implemented callback, catalogue search via existing `/tg`, curator contact for both roles, secondary account/profile links.
- Replace welcome with a short Russian introduction and three next actions; remove unverified schedule/certificate claims.
- Add home button to contact and `/shop`/`/katalog` responses, use formal «вы» consistently, and add a safe explicit fallback for unknown callbacks.
- Chat-native search/product detail would need dispatcher wiring and bounded public-product reads. This is a separate vertical slice, not solved by copy or by advertising an unimplemented adviser.

## Verification scope

Offline source/handler tests only; no Telegram device/live UX verification. Existing webhook and concurrent channel import work remain untouched.

## Local result

- Updated customer help and global command definitions; admin report/draft access remains in role-aware help/menu. This does not remotely synchronize Telegram commands: those are applied only by the existing admin settings actions.
- Added home/curator navigation to customer command responses and rich/plain arrival/order responses. Order details and favourites have explicit buttons. Arrival text/buttons both cap at six. Formal Russian «вы» retained in revised copy; removed the future-wishlist promise.
- Translated existing admin keyboard labels to Russian without changing URLs/callbacks. Did not edit webhook, channel modules, SQL, product persistence or `PROJECT_STATE.md`; other workers' changes in those files are not part of this UX task.
- RED observed: first UX run 8 failures/1 pass, navigation run 8 failures/1 pass, successful-status button regression 1 failure/9 passes. Final run: **55/55 tests across 7 files** (customer UX/navigation, admin bot/menu, rich fallback, client, payment validation). `npx tsc --noEmit` exit 0; scoped ESLint exit 0; `git diff --check` exit 0.
- A first typecheck briefly failed on the concurrently-created channel review page import; final unchanged-scope typecheck passed once that worker completed the file. No production build or DB integration suite run; no live calls or writes.
- Remaining: shared-route welcome/main/contact/catalogue navigation, unknown callback fallback and chat-native search. New home buttons return to the existing main menu, not a previous-result stack; product photos/details remain in the supplementary Mini App. The new curator button exposes existing contact instructions; it does not automatically attach the selected product.
