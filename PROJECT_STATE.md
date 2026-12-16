# PROJECT_STATE — Galerie der Zeit

## Live Domain `zeit.apps.dadakaev.tech` Configured — 16 December 2026

2026-12-16 14:36 UTC · (this commit) · Set production domain to `https://zeit.apps.dadakaev.tech` across `.env.example`, `COOLIFY_SETUP.md`, and `src/lib/site-url.ts` build-phase fallback.

## Brand Logos, PWA Icons, Secondary Pages & Coolify Guide — 12 December 2026

2026-12-12 02:04 UTC · (this commit) · Final launch polish for **Galerie der Zeit**:
- **Brand Emblem & PWA Icons:** Replaced `"du Temps"` with `"der Zeit"` in `public/images/galerie-logo.png`, `galerie-logo-red.png`, `galerie-logo-extended.png`, and `galerie-logo-red-extended.png` (preserving exact spotlight geometry, watermark removed), regenerated all PWA/Apple icons via `npm run gen:icons`, and localized `src/app/opengraph-image.tsx`.
- **Remaining Customer Flows:** Localized `/checkout/*`, `TrustStrip`, `/datenschutz`, `/impressum`, `/widerruf`, `/instagram`, and `/kunde/*` (profile, orders, collection, password reset, B2B, Telegram claim) to English & USD.
- **Deployment Guide:** Added `COOLIFY_SETUP.md` with required/optional ENV variables and the 3-step launch checklist.

## Initial Fork & English / USD Localization — 11 December 2026

2026-12-12 01:55 UTC · `31b772f` · Initial push to `https://github.com/Magaloko/Galerie-der-Zeit` — independent English-language clone **Galerie der Zeit** (`galerie-der-zeit`) created from the verified Galerie du Temps baseline:
- **Repository & Identity:** Clean standalone repository at `C:\Users\Mo\Documents\galerie-der-zeit` (`package.json` name `galerie-der-zeit`, `.githooks` active, own fresh PostgreSQL database & empty catalog).
- **Brand, Locale & Currency:** Rebranded from Galerie du Temps (`GDT`) to **Galerie der Zeit** (`GDZ`), default locale `en`, default currency `USD` (`en-US`), shipping from Vienna / Europe worldwide.
- **Full 1:1 Surface Scope:** Public storefront (Vintage Home, Catalog, Product Detail Passport, Journal, About, Links, Contact, Shipping, Cart, Legal), Telegram Mini App (`/tg/*`) & Bot, Admin (`/admin/*`) & Mobile Operator App (`/app/*`).

## Next Steps for Production Launch
1. Create a new GitHub repository (e.g. `galerie-der-zeit`) and add it as `origin`.
2. Provision a fresh PostgreSQL database and Supabase Storage bucket; copy `.env.example` to `.env.local` and fill in secrets (`DATABASE_URL`, `NEXTAUTH_SECRET`, `NEXT_PUBLIC_SITE_URL`, `SUPABASE_*`, `STRIPE_*`, `TELEGRAM_*`, `DEEPSEEK_API_KEY`).
3. Run `npm run db:migrate` and `npm run db:admin` to initialize the schema and create the first admin user.
4. Update `src/config/contact.ts`, `src/config/links.ts`, and `public/images/` (logo/brand marks if desired) with the final Galerie der Zeit domain, Telegram bot/channel handles, and contact details.
