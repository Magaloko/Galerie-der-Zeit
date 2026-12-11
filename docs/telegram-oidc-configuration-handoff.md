# Telegram OIDC configuration handoff — 2026-11-08

> Update9November: owner supplied the OIDC pair in Coolify. Production runtime-only records and unchanged deployed values were verified without displaying secrets. Telegram browser login is now published; the visible buttons and authorization starts are verified. See [the current release report](telegram-browser-release-2026-11-09.md). The investigation below records the earlier configuration state.

## Scope / outcome
Read-only provider/configuration investigation; only this new sanitized documentation file was written. No Coolify environment writes, deployment, restart, migration, account changes, BotFather messages, token creation or rotation. Existing OIDC client credentials were **not found in the inspected Gallery configuration**; this does not prove that no client already exists in BotFather or an owner's private password manager. No secrets were printed or copied.

## Verified live target
- Coolify application ID `13`, UUID `ifw5pynmog6mou09fo57wsk6`.
- Name `galerie-du-temps:main-ifw5pynmog6mou09fo57wsk6`; repository `Magaloko/GalerieDuTemps`, branch `main`.
- FQDN `https://galerie.apps.dadakaev.tech`; status `running:healthy`.
- Running container `ifw5pynmog6mou09fo57wsk6-20261106T212343`, image `ifw5pynmog6mou09fo57wsk6:afd6758f6f68f76231ccbbf3f2d67e5598ea8fea`, started `2026-11-06T21:27:48.371394858Z`.
- Public GET `/api/auth/providers`: `google`, `social-complete`, `credentials`; no Telegram. This is configuration evidence, not a completed login.
- Live container has no Telegram-named environment variables. Exact Gallery Coolify environment metadata has no Telegram/OIDC keys (including preview rows). Google ID/Secret are present as runtime-only variables.
- Inspected local Gallery candidate environment files in `/root/GalerieDuTemps-telegram-local`, `/opt/workspaces/GalerieDuTemps`, and `/data/coolify/applications/ifw5pynmog6mou09fo57wsk6`: no `AUTH_TELEGRAM_*`, `TELEGRAM_CLIENT_*` or `TELEGRAM_OIDC_*` key names. Neither checkout has a real `.env` file; `.env.example` is not credential evidence. No Gallery/Telegram-named credential files were found in the inspected `/root/.config`, `/root/.secrets`, `/root/secrets` locations. Scope was deliberately not expanded to unrelated applications, private conversations or broad secret stores.
- Bot expected from existing project handoff: `@galeriediutemps_bot`. BotFather ownership and actual client registration were not independently inspected.

## Official setup, verified from current Telegram documentation
Source: https://core.telegram.org/bots/telegram-login (retrieved directly over HTTPS on 2026-11-08); discovery: https://oauth.telegram.org/.well-known/openid-configuration (also fetched directly).

1. In the legitimate owner's Telegram, open **@BotFather's mini app** (not merely legacy `/setdomain` chat commands).
2. Select the existing **galeriediutemps_bot** bot, then **Login Widget**.
3. Inspect the existing **Allowed URLs** before changing anything. Required entries:
   - Website origin: `https://galerie.apps.dadakaev.tech`
   - Exact OIDC redirect URI: `https://galerie.apps.dadakaev.tech/api/auth/callback/telegram`
   Telegram documents both origins and specific redirect URIs as Allowed URLs; do not substitute `/login`, a trailing-slash variant, a wildcard or a Mini App URL. Preserve legitimate existing entries. Adding a missing URL is an owner action, not performed by this investigation.
4. The same section displays the **Client ID** and **Client Secret**. Reuse the existing pair if present. Do not regenerate/rotate or create another bot. The Bot API token is **not** the OIDC Client Secret, and bot username is not the Client ID. Do not derive credentials from the Bot API token.
5. Under **Login Widget > Advanced**, inspect the signing algorithm. **RS256** is the documented default and fits this integration; do not change it unnecessarily. `EdDSA` and `ES256K` reject `profile`/`phone` because they are restricted to `openid`; ES256 also exists but is not required here.

This is the exact navigation documented by Telegram, not a claimed inspection of the owner's BotFather UI. Telegram does not document an additional intermediate 'Bot Settings' menu on this page.

## OIDC contract for local Codex
- Issuer: `https://oauth.telegram.org`.
- Discovery: `https://oauth.telegram.org/.well-known/openid-configuration`.
- Authorization: `https://oauth.telegram.org/auth`; token: `https://oauth.telegram.org/token`; JWKS: `https://oauth.telegram.org/.well-known/jwks.json`.
- Authorization Code Flow (`response_type=code`), PKCE **S256**, unpredictable state and nonce; server-side token exchange using **client_secret_basic**. Discovery also advertises client_secret_post, but Basic is the documented manual flow and current intended implementation.
- Request only **`openid profile`**. `openid` is required. Do not request `phone` or `telegram:bot_access` merely to sign in. JavaScript SDK `write` scope spelling is not the OIDC `telegram:bot_access` scope.
- `profile` provides `id`, `name`, `preferred_username`, `picture` directly in the signed **ID token**. Telegram has **no separate UserInfo endpoint**. Configure Auth.js to consume ID-token claims rather than making a UserInfo request.
- Validate signature/JWKS, issuer, client audience, expiry and flow bindings before trusting claims. Resolve an existing Telegram bot/chat binding from verified numeric profile **`id`**, not opaque **`sub`**, display name, username or email. Preserve internal account/role boundaries and existing confirmation requirements; provider login alone does not authorize account creation, merging or admin access.
- Discovery's advertised claims list omits `id`, although the official profile-scope table and ID-token example explicitly include it. Do not interpret the discovery omission as permission to fall back to `sub`; require the actual verified `id` claim and fail closed if absent.

## Secure manual transfer (no secrets in chat)
Preferred: the owner opens the authenticated **Coolify** UI, checks the exact application UUID/domain above, then privately enters the BotFather Client ID as `AUTH_TELEGRAM_ID` and Client Secret as `AUTH_TELEGRAM_SECRET` in its Environment Variables section. Explicitly select **runtime enabled**, **build-time disabled**, non-preview production scope, and mark as secret/sensitive wherever the installed UI supports it. No `NEXT_PUBLIC_` variables and no build arguments. Never press Deploy/Restart/Redeploy. If the installed UI's save action cannot be proven to avoid deployment, stop instead of saving and use an owner-managed encrypted password manager pending a separately verified write path.

Alternative for local Codex: owner transfers the pair directly through a password manager or a private owner-created file outside Git, in a mode-0700 directory with file mode 0600, e.g. `/root/.config/galeriedutemps/telegram-oidc.env`. Enter values in a private local editor (not shell command arguments/history, shared terminals or chat). Codex should read that file without displaying contents and use an audited encrypted Coolify env write path only after proving it does not queue deployment. Never place secrets in this handoff, commit them, attach screenshots containing them, dump all envs, or feed BotFather credentials into build logs.

After a separately authorized config save, read back **only** the two exact variable records, confirm encryption through Coolify's model/storage behavior, verify runtime=true/buildtime=false/preview=false and in-memory value equality without printing values or hashes, and compare deployment queue/container identity before and after. A config save is not activation: the current live image does not expose Telegram, and production release/migration/login acceptance remain separate gates. This investigation made no save because no legitimate existing OIDC pair was available.

## Remaining owner action
Inspect the existing BotFather Login Widget registration and privately supply/store the actual OIDC pair. No further production deployment is authorized by this handoff; parallel local Codex/review work must remain isolated. Existing project planning/verification documents were read but not edited.
