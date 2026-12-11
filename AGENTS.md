<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# §0 — IDENTITY & STATE (READ FIRST)

This repository is **Galerie der Zeit** (English-speaking European vintage & antiques e-commerce gallery, USD, shipping worldwide from Vienna / Europe).
Before working, verify you are in the right project:

```bash
git remote get-url origin                               # MUST contain: Magaloko/Galerie-der-Zeit
node -e "console.log(require('./package.json').name)"   # MUST be: galerie-der-zeit
```

Read **`PROJECT_STATE.md`** in the repository root for the current state, setup instructions, and changelog.

### On Every Push — Update `PROJECT_STATE.md`

`.githooks/pre-push` blocks pushes whose latest commit did not update `PROJECT_STATE.md`.
Enable hooks once per clone:

```bash
git config core.hooksPath .githooks
```

## Production / Coolify Deployment

- **Database:** Dedicated PostgreSQL instance (`DATABASE_URL`), initialized via `npm run db:migrate` and `npm run db:admin`.
- **Uploads / Storage:** Primary via Supabase Storage (`SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`), with persistent Coolify volume (`UPLOAD_DIR=/app/public/uploads` or `/data/uploads`) for fallback.
- **Locale & Currency Defaults:** `NEXT_PUBLIC_DEFAULT_LANGUAGE=en`, `NEXT_PUBLIC_DEFAULT_CURRENCY=USD`, `NEXT_PUBLIC_DEFAULT_COUNTRY=US`.
- **Emergency Showcase Mode:** `EMERGENCY_SHOP_DISABLE=true` forces showcase-only mode (`kaufen_aktiv=false`, fail-closed) without DB writes.
