# Product channel albums and editor details

Prepared on `feat/telegram-product-albums-20261113`, based on PR40 (`8caa65e`). No deployment or actual Telegram messages. PR40 remains a dependency and has passed its existing CI.

## Behavior

New publications read all canonical product images, main first, then sort order with deterministic tie breakers, deduplicating URLs. Two to ten images use Telegram media groups; a single remainder uses a photo message. Multi-photo publications then send one separate product text with the existing product/curator deep-link buttons. Albums themselves have no unsupported inline keyboard.

Migration128 extends the existing service-only post table with every confirmed media message ID/URL and an idle/sending/uncertain claim. Existing single-photo/text records retain their primary messages; extra photos are appended without reposting the main picture. Unknown legacy message types block automatic extension rather than guessing and duplicating a photo.

Initial and additional photo batches reread current public eligibility and photo order under a product row lock. Each successful batch checkpoints and commits before the next. A durable claim exists before new outbound sends; failures after a send or uncertain commit require reconciliation and never trigger a blind resend. Same-client checkpoints avoid nested pool checkout exhaustion. Final initial text/buttons also recheck current visibility/teaser pricing under lock. Hidden/sold products receive no new photos or private available captions.

Saves reconcile known image slots, append newly added photos and delete obsolete trailing media. Every slot is edited on retry even when its stored URL matches the desired URL: a previous partial edit may have succeeded remotely without a committed ledger update. Unchanged-message responses and already-deleted messages are safe to reconcile. Channel operations show confirmed photo count and pending/uncertain photo status. Sold actions support the separate text of album publications and clear buttons.

Additional product information now has a compact disclosure heading and three semantic groups: description, history/features, availability/display. Short description is a multiline field; helper copy, SVG icons, themed surfaces and responsive history fields improve scanning. Field state, optionality, accessible names, dirty baseline and save payload remain covered by existing behavior tests. Checkbox accessible name remains stable after adding helper text.

## Verification

120 distinct tests across10 files passed: combined103 in9 files plus17 API-client cases (the synchronization suite was also rerun). Seven new real PostgreSQL cases verify idempotent migration, main-first image order and persistence, legacy extension, unknown types, durable claims/rollback, removal failure/retry and concurrent hide serialization using `pg_stat_activity` lock evidence. Existing real DB sold lifecycle also passed. New behavior was reproduced failing before implementation; review regressions were reproduced failing before fixes.

TypeScript passes. Final scoped ESLint:15 files, zero errors and zero warnings. `git diff --check` passes. Six actual TSX/project-CSS browser cases at320/390/768px in light/dark: no horizontal overflow or page errors, all groups accessible, edits save description/material/location/featured while preserving historical origin and stock. Next/auth/actions are mocked in this local preview; shell background token matches the actual Telegram layout. Screenshots: `docs/verification/channel-albums-20261113/`.

Independent review identified concurrency, unknown-legacy, partial-edit and final-legacy-photo issues; all corrected. Final reviewer independently reran33 focused cases with no important/critical findings. Full production build and complete suite remain PR CI checks; no heavy local Next build was run.

## Operational limits

- Additional photos appear at the current channel timeline position; Telegram does not insert them into an old album or move them beside an old post.
- Old Telegram messages may not be deletable. A failed removal is reported, not marked synchronized. Removing the final image from an old single-photo publication requires manual channel reconciliation because a photo message cannot become text through media editing.
- Unknown/uncertain publication records require inspection and message-ID reconciliation before they can be released for another send. The feature deliberately has no blind retry/reset button.
- No real channel acceptance test, customer login, payment or bot notification was executed. Existing products, orders, stock and live configuration were not changed. Only the disposable labeled PostgreSQL fixture and isolated local preview were used and removed after verification.
