# Telegram product intake implementation plan

Approved design: user approved the preceding audit recommendation with “Empfehlung folgen”.
Goal: reliable photo intake, explicit currency, draft-first creation, review and explicit publication, direct Telegram navigation and recoverable failures.
Architecture: reuse product editor and private admin authorization; harden existing intake rather than introduce another catalog. Keep RU user interface.
Execution skill: subagent-driven-development, with focused tests before changes and final review.

- [x] Currency parser: return amount and currency, reject ambiguous/unsupported input, preserve legacy parser tests.
- [x] Intake: always hidden draft; durable album/photo receipt, idempotent retry, visible failures and received photo count, no silent timeout drops. Preserve caption when not on first delivered photo.
- [x] UX: direct add entry, instructions, draft buttons, recoverable creation errors, product review before publish, next-product and channel actions.
- [x] Independent review: fixed stale gallery, exposed-product late photos, terminal deleted-product retries, decimal fields and runtime schema defaults. 243 Telegram-related tests in 38 files passed.
- [x] Final typecheck and lint of all changed TS/TSX files passed; prepared local feature commit. Real PostgreSQL migration/concurrency and native device acceptance remain rollout requirements.

Constraints: existing uncommitted connected-experience changes belong to prior authorized work; preserve them. No production writes, sends, migrations or main push. Only 2 GB disk free; no broad Docker suite/build concurrently. Repository identity already verified by package and ancestry from canonical mirror (origin points to server clone).
