# Telegram category discovery implementation

Based on the owner's accepted recommendation and docs/superpowers/specs/2026-11-13-discover-swipe-design.md. Implement inline, independently of PR41. No deployment.

- [x] Add failing model/API tests for safe filtered pagination, fresh available photo lookup, teaser/private redaction and idempotent wishlist insertion receipt. Add the dedicated public API/DTO/model helpers and stable catalogue tie breaker.
- [x] Add failing component behavior tests, then the swipe deck with pointer/tap/buttons, lazy photos, in-memory round/undo, wishlist requests, end/retry and reusable embedded contact dialog. Preserve asynchronous product context and native accessibility.
- [x] Integrate default category entry and URL grid toggle while preserving existing search/availability/filter navigation. Add themed responsive CSS and reduced-motion behavior.
- [x] Verify targeted unit/DB checks, TypeScript, lint, real component browser cases and independent review. Document previews/limits, commit and create PR depending on PR40. Let full CI run; do not publish.

Local verification and independent review completed. PR creation and full CI are tracked in the implementation report.
