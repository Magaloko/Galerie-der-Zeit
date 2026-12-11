# Telegram connected experience

Approved scope: user's “Mach das” approves the preceding bot/channel/group proposal. Implement locally on feature/telegram-connected-experience; no live posts or production push.

## Constraints
- Existing RU customer UI, active server-side admin/VIP checks, existing order and reservation semantics.
- Public groups never receive personal order data, linking tokens or admin tools.
- Reuse CRM and message tracking. No duplicate send after ambiguous delivery.
- Ruling: local package galeriedutemps and verified ancestry from the existing Magaloko/GalerieDuTemps bare mirror establish identity; origin is its server clone. Network authentication is unavailable, so release remains local.

## Task 1 — Bot navigation and group routing
- Test guest/customer/admin menus, private-only sensitive commands, addressed group commands, passive group silence, callback actor validation.
- Centralize user menu and role-specific command lists; add VIP entry only after membership check; preserve legacy command aliases.
- Group help uses URL links into private bot, never web_app buttons; ignore channel updates and ordinary conversation before any lead creation.
- Settings button points to /tg/settings; admin menu prioritizes Today, Inbox, Products, Channel.
- Run focused bot/webhook tests.

## Task 2 — Product entry and channel lifecycle
- Test product links and sold post updates for text/photo, authorization, stale inventory and Telegram errors.
- Add URL button to private bot using start=item_<product UUID> and start=ask_<product UUID>; parent integrates routing before account-link tokens.
- Preserve exact product context; render only public available product data; inquiries use Mini App /tg/produkt/<slug> with inquiry intent.
- Add explicit authorized sold-label action for tracked posts; preserve original content, remove purchase keyboard, record result, surface errors. No live edits during development.

## Task 3 — Operations and notifications
- Reuse CRM task ownership/status in a native Telegram worklist; make it reachable from Today and expose inbox and channel work.
- Build authenticated notification settings separating existing order notifications from optional news. Reuse existing preference if semantically correct; migration for new preference only when needed.
- News delivery must honor preference; admin routine summaries are on-demand daily report until a scheduler is configured. Do not claim unattended scheduling.
- Test ownership/auth and opt-out behavior; run typecheck, lint, relevant integration tests/build.

## Review and release
- Review whole diff for privacy, duplicate sends, broken navigation and notification semantics.
- Update PROJECT_STATE.md with exact verification and remaining external setup/device checks.
- Keep commits on feature branch; live pinning/publishing and production deployment remain separate external operations.
