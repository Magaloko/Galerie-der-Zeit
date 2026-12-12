# PROJECT_STATE — Galerie der Zeit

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
