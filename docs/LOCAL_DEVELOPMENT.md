# Local Mini-App Preview

Run `npm ci`, then `npm run dev` or `npm run dev:local` (`npm.cmd` on Windows PowerShell if its script policy blocks npm.ps1).
The first start initializes PostgreSQL 17 and applies the repository migrations to a new local database. Docker is not required.

- Customer: http://localhost:3010/tg?local_role=customer
- Admin: http://localhost:3010/tg/admin?local_role=admin
- Guest: http://localhost:3010/tg?local_role=guest
- Dark theme: add `&local_theme=dark`; light theme: `&local_theme=light`.

The selected role persists in this tab. Open the appropriate role URL again to switch.
The normal Telegram signature, role and session checks are used with synthetic identities; there is no production login bypass.
The browser simulator is available only in development with the isolated database and a synthetic bot token.

The database binds only to 127.0.0.1:55432. App requests bind only to 127.0.0.1:3010.
Six synthetic products use repository images. Local credentials are `local-admin@example.test` or `local-customer@example.test`, password `LocalPreview123!`.
No production dump, customer records or production credentials are copied. Runtime credentials, persistent database files and uploads live in ignored `.local-preview/`.
Restarts retain local edits and orders. Ctrl+C or `npm run dev:local:stop` shuts down the app and database.
The authenticated shutdown endpoint binds only to 127.0.0.1:3011; its random credential stays in `.local-preview/config.json`.

The launcher blanks credentials from existing `.env*` files and inherited provider variables before Next loads its environment.
Its Node network guard permits only loopback TCP/HTTP connections, including child processes. Real Telegram messages, mail, AI, external storage and online payments are unavailable.
Their screens can be inspected, but real provider success is not simulated. Native Telegram gestures, invoices, camera and OIDC still require separate integration testing.
Do not enter production secrets into local settings. Both development scripts use the isolated launcher. Starting Next directly (`npx next dev`) bypasses it and still uses the existing `.env.local`.

`npm run test:local` starts the cluster and runs the tests against the separate disposable `gdt_local_test` database, never the preview database.
Stop `dev:local` before running this command; the cluster port and data directory have one owner at a time.
Run a focused scope with `npm run test:local -- src/lib/__tests__/db-produkte.test.ts`.

Develop on feature branches, verify locally, and publish to main/Coolify only with explicit release approval.
