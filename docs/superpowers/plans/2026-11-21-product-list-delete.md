# Product list deletion

**Goal:** Delete a product directly from its expanded Telegram admin list card.

**Approach:** Reuse `produktEntfernenAction` and its existing authorization, name check, relationship guards, audit and cache invalidation. Add a clearly labelled destructive button below the full editor link. Confirm the product name and irreversible deletion before calling the action. Keep the row on cancellation, blocked deletion or network failure; remove it and refresh the current list on confirmed success, retaining search and pagination. Prevent repeated submission and competing row mutations during deletion. No database migration or Telegram send is required.

## Task

- [x] Add mounted component regressions covering cancellation, success, blockers, network failure and duplicate submission.
- [x] Run them before implementation and confirm missing-control failures (7 expected failures).
- [x] Add the button and handler in `produkt-row.tsx` using the existing server action.
- [x] Run the row, editor and server deletion tests, TypeScript, scoped lint and diff checks. Final targeted batch: 75/76 passed with one existing editor timeout; the entire 37-case editor file passed in isolation. Eight new row tests passed, including a red/green regression for an earlier save timer clearing a later deletion error. Independent review has no remaining important findings.
- [x] Record the result in `PROJECT_STATE.md`; deployment requires the repository's explicit publication approval.

Production compilation succeeded before the final reviewed error-state correction; the build was stopped during TypeScript to apply that correction. No final complete production build or native Telegram visual check is claimed. Final TypeScript and scoped ESLint passed. No production data or Telegram messages were changed. The Berndorf channel repost remains pending the owner's confirmation that the existing photos were deleted.
