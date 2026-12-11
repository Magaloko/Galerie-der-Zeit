# Independent review: Telegram browser login · 2026-11-08

> Local continuation: the P2/P3 implementation findings below have been addressed on the handoff branch. Current changes, independent follow-up review and verification limits are recorded in [the bugfix report](telegram-browser-bugfixes-2026-11-08.md). The original review below describes its stated historical revision.

## Verdict and limits
Independent source/dependency review is complete for implementation commit `fee779cea929d13af087137cd144899f81d2ca77`. No critical/high account-takeover, privilege-escalation or replay issue was identified in the reviewed paths. This is **not release approval**: P2 and P3 below remain open for local Codex continuation. This follow-up records findings only; application code is intentionally unchanged.

The reviewer did not run tests or perform a real Telegram IdP roundtrip. The separately recorded full disposable-DB suite passed **1018/1018**, with no skips; it does not cover away these findings. Fresh builds remain blocked by the font/import-map failure and inherited inbox `PageProps` validation failure documented in the handoff. Real IdP acceptance, build resolution and separate release authorization remain required.

## P2 — nullable Telegram customer email reaches password action
**Status: open; leave implementation to local Codex.**

`social-login.ts` permits an existing confirmed Telegram customer with `email = NULL`, while the customer interface still types email as nonnullable. In `src/app/kunde/passwort/actions.ts:34`, `session.user.email!` is passed to `customerByEmail`; its `email.toLowerCase()` then crashes for this valid passwordless/no-email account state. The non-null assertion does not provide a runtime check.

Recommended continuation:
- Resolve the authenticated customer by immutable session customer ID, not an optional/mutable email address.
- Explicitly handle passwordless/no-email states in password-management behavior and UI.
- Make nullable email typing reflect actual database/session states and audit downstream consumers.
- Add regression coverage for a confirmed Telegram customer without email opening/submitting password management, plus existing email/password-account behavior.
- **Do not fabricate a placeholder email** to bypass the invariant.

## P3 — ID-token signature assurance was overstated
**Status: assurance wording corrected here and in existing handoff/verification docs; explicit JWKS verification implementation/testing remains unperformed.**

The installed `@auth/core` callback uses oauth4webapi `processAuthorizationCodeResponse`, validating the configured algorithm, issuer, audience and token claims/flow expectations. The separate `validateApplicationLevelSignature` function is not called in that reviewed callback path. Therefore the earlier blanket claim that Auth.js cryptographically verifies the ID-token signature is not supported by this source inspection.

Tokens are received directly from the provider via a TLS-backed authorization-code exchange; this is not evidence of a demonstrated forgery or takeover. Describe the existing assurance precisely as TLS-backed code-flow/token claim validation, not independently demonstrated JWKS signature verification. Claim explicit cryptographic JWKS verification only if separately implemented and tested. Local Codex should assess that requirement and add protocol/regression coverage before stronger assurances are made.

## Security properties reviewed
- Positive safe numeric Telegram profile `id`, not opaque `sub`, username, display name or email, selects the existing binding.
- Existing binding is reread under locks; ambiguous matches fail closed.
- Current roles/activity and existing admin TOTP checks remain enforced.
- No automatic account creation, linking, merges or privilege grants.
- Browser proofs are hashed, five-minute, five-attempt and one-use, with transactional consumption.
- Migration 121 changes only the provider constraint and preserves migration 120 and its RLS protections.

## Handoff boundary
No deployment, main merge/push, production migration, environment/configuration mutation or source fix is authorized by this report. Continue on the same feature branch; fix P2 with regression tests locally, resolve build gates, assess P3 protocol assurance and complete owner-authorized real IdP acceptance before proposing a release.
