# Contact request photos implementation plan

> Execute inline with superpowers:executing-plans. No delegation needed.

**Goal:** Clients can send reference photos with a Mini App inquiry and the team can read them privately.
**Architecture:** Existing contact POST accepts bounded authenticated multipart as well as legacy JSON; Sharp normalizes images. A private PostgreSQL photo table and existing message attachments commit atomically. An admin-only image route serves bytes. The contact composer previews selected files and both inbox views render protected attachments.
**Tech stack:** React, Next.js16, Zod, Sharp, PostgreSQL.
**Spec:** ../specs/2026-11-17-contact-request-photos.md

- [x] Write failing tests for file validation/bounded parsing, authenticated uploads and image reads, transaction/idempotency, composer photo-only submission and retry retention.
- [x] Implement shared limits, normalized image parsing, migration129 and atomic lead/message/photo storage; preserve legacy callers of leadAusKanalErstellen.
- [x] Add multipart support to contact POST and the private admin photo GET endpoint.
- [x] Add composer previews/removal and shared attachment gallery to Telegram/web inboxes.
- [x] Run targeted tests, genuine isolated PostgreSQL migration/rollback/access cases, TypeScript/ESLint and mobile browser verification including recipient gallery.
- [x] Record verification and boundaries, commit the feature without publishing it.

Review focus: unauthorized or chunked oversized bodies must not reach storage; disguised/animated/huge-pixel images fail; retry does not duplicate messages/photos; database errors roll back all records; customer images never use public product storage or arbitrary client-supplied URLs.

## Execution ledger

- Ruling: store bounded, normalized private bytes in a separate PostgreSQL table rather than the public product bucket or a new external bucket. Atomicity and existing DB access require no new production credentials or storage configuration.
- Ruling correction after full CI: this feature uses the next contiguous migration129. The earlier reservation of129 for the unpublished order-trash branch was incompatible with sql-migrations.test.ts. That separate branch must renumber its migration before integration. Only the filename/reference changed; SQL content is identical.
- RED: existing UI lacked file picker; multipart returned400; new helper module absent. GREEN: upload/auth/normalization/composer and existing compatibility cases pass.
- Fresh whole-branch reviewer found one Important issue: a custom caption shorter than5 characters was silently replaced. Added a failing «ваза» regression, preserved all nonempty custom captions, and allowed one-character photo captions server-side while retaining the legacy text-only minimum.
- Isolated PG:5 new cases passed; combined with the existing Telegram inbox suite11/11 passed. Includes atomic rollback, concurrent deduplication, migration reapplication, RLS flag and cascading cleanup. Initial60s schema setup timed out under host load; a180s setup allowance completed successfully, with the final full two-suite run taking29s.
- Browser:4 composer cases320/390px light/dark, plus2 recipient gallery/viewer cases. Real TSX/CSS, action/auth fixtures, generated sample images; no production sends. Native modal preserves the authenticated Mini App webview and closes by Escape without leaving body scroll locked.
- TypeScript and scoped ESLint passed. Final targeted regression run and cleanup are recorded in the implementation report.
