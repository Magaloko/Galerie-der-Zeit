# Session-Handoff — 2026-06-03

> **Für:** Weiterarbeit im Terminal / nächste Session
> **Stand:** Commit `8ba8d1e` (live auf Coolify), Working Tree sauber

---

## Schneller Wiedereinstieg (Clean-Start-Checkliste)

**Windows (cmd.exe oder PowerShell) — KEINE `~`/`#`-Bash-Syntax:**
```
cd /d C:\Users\Mo\Documents\vintage-market
git pull
git remote get-url origin
node -e "console.log(require('./package.json').name)"
git config core.hooksPath
```
Erwartet: remote `…Magaloko/GalerieDuTemps`, name `galeriedutemps`, hooksPath `.githooks`.
(In PowerShell 7 statt `cd /d …` einfach `cd C:\Users\Mo\Documents\vintage-market`.)

Dann lesen: **dieses Dokument**, `PROJECT_STATE.md` (Changelog oben), und den
freigegebenen Plan `C:\Users\Mo\.claude\plans\virtual-knitting-hejlsberg.md`.

**Verifikation (je Zeile, `&&` geht in cmd + PowerShell 7):**
```
npx tsc --noEmit
npx vitest run
npx next build
```
**Dev-Server:** `npm run dev -- -p 3005` → http://localhost:3005

---

## Was in dieser Session passierte

### Hero (HeroLogoSpotlight) — abgeschlossen
- Mehrere Iterationen (Titelblock-Versuch → verworfen) → **auf Urversion `b886cbb` (29.05.) zurückgesetzt**:
  Cobalt `#1B2566`, quadratische Logos, `100svh`, zentriert, eine Vignette, Hinweis sichtbar.
- **Einzige Ergänzung ggü. Urversion:** `logoScale`-Prop (Admin-Logo-Größe-Regler).
- **Admin-konfigurierbar** (`/app/heros`, Variante „Логотип"): Eyebrow, CTAs, Logo-Größe
  via `getSpotlightConfig`/`setSpotlightConfig` (JSON-Key `home_hero_spotlight` in
  `affiliate_einstellungen`). Variante Slider/Spotlight/Aus über `home_hero_variant`.
- **Mobile-Reveal:** Auto-Orbit kräftiger (Amplitude 0.30) + pulsierender Lichtkegel;
  Hinweis mobil ausgeblendet. **Achtung:** echtes Hover erreicht die Stage nie (Content
  `z-10` überlagert) → Reveal läuft NUR über den Auto-Orbit (auch auf Desktop). Scrollen
  war nie blockiert.

### TODO-Audit verifiziert + Gruppe A umgesetzt
- Ein anderes Tool hatte 9 Issues (#2–#10) angelegt. Verifiziert: real, korrekt, keine Dups.
  **Ein übersehener TODO** → **#11** neu angelegt (`getAccountStatus` in `stripe.ts`).
- **Gruppe A erledigt & geschlossen (#6/#7/#8/#9/#10), Commit `c1a27ab`:**
  - i18n-Keys `nav.home`/`nav.quiz`/`nav.kunde_account`/`footer.neue_eingaenge` in ru/en/kz;
    `footer.tsx`/`mobile-tab-bar.tsx`/`mobile-drawer.tsx` auf `t.*` umgestellt.
  - Free-Shipping-Schwelle konfigurierbar: `SystemEinstellungen.free_shipping_threshold_cents`,
    Admin-Feld (Sektion „Доставка"), **Migration `067`** (seedet die Zeile, da
    `systemEinstellungAktualisieren` ein UPDATE ist), `warenkorb/page.tsx` → Prop an `client.tsx`.
  - CI (#10): Workflows existierten bereits → nur `TESTS.md` aktualisiert.

### UI-Feinschliff + Dev-Experience (neueste Commits)
- **Header responsive (`f0992ab`):** horizontale Nav erst ab `lg` (1024px), darunter
  Hamburger; Wortmarke `clamp(26→36px)`; Bottom-Tab-Bar + Spacer bis `lg` mitgeführt.
  Behebt die Nav-↔-Logo-Überlappung bei schmaler Desktop-Breite.
- **Wortmarke komplett groß (`8ba8d1e`):** `.wordmark-italic` `text-transform: uppercase`
  → Logo überall einheitlich **„GALERIE DU TEMPS"** (italic bleibt).
- **Dev-Experience (`ea2528f`, beide dev-only, Prod inert):** `next.config`
  `allowedDevOrigins` (LAN/Tailscale-Zugriff; weitere IPs via ENV `NEXT_DEV_ORIGINS`);
  Uploads-Route proxied im Dev fehlende Bilder vom Live-Server (ENV
  `DEV_UPLOADS_FALLBACK_URL`) → Katalogbilder lokal sichtbar statt 404.

---

## OFFEN — Gruppe B: Payment-Integrationen (#2/#3/#4/#5/#11)

**Status:** bewusst aufgeschoben, **wartet auf Sandbox-/Test-Keys**. Erst dann
provider-weise implementieren + **gegen Sandbox testen, bevor gepusht wird**
(kein ungetesteter Geld-Code in `main`). Detaillierter Plan + Datei-für-Datei-Schritte:
`C:\Users\Mo\.claude\plans\virtual-knitting-hejlsberg.md`.

Alle Wege sind **env-gated** (`providerEnvOk()` in `src/lib/payment/methods.ts`,
`cfg.ready` in `stripe.ts`) → ohne Keys bleibt alles inaktiv (Prod sicher, kein Fehler).

| Issue | Bereich | Benötigte ENV (du) |
|---|---|---|
| #2/#11/#3 | Stripe Connect (`stripe`-SDK ist installiert) | `STRIPE_SECRET_KEY` (sk_test_…), `STRIPE_CONNECT_CLIENT_ID`, `STRIPE_WEBHOOK_SECRET` |
| #5 | PayPal (REST via fetch) | `PAYPAL_CLIENT_ID`, `PAYPAL_SECRET`, `PAYPAL_MODE=sandbox` |
| #4 | NowPayments Crypto | `NOWPAYMENTS_API_KEY`, `NOWPAYMENTS_IPN_SECRET` |

Referenzmuster für Checkout-Routen: `src/app/api/checkout/bank-transfer/route.ts`.
HMAC-Webhook-Verifizierung als Vorbild: `src/lib/payment/kaspi.ts`.

---

## Wichtige Projekt-Gotchas (sonst Zeitverlust)

- **Dev `.env.local` `DATABASE_URL` = PROD-DB.** `npm run db:migrate` wirkt direkt auf Prod;
  Migrationen werden **manuell** eingespielt (Auto-Migrate beim Deploy ist opt-in via
  `RUN_MIGRATIONS_ON_BOOT`). Reads/Writes im Dev treffen echte Daten → vorsichtig.
- **Service-Worker cacht Dev-Assets** (`gdt-static-v3`): nach Code-Änderung im Preview/Browser
  vorher SW entregistrieren + Caches leeren, sonst alte Version. (Siehe Memory `dev-preview-setup`.)
- **Headless-Preview pausiert `requestAnimationFrame`** (`document.hidden=true`) → Animationen
  wirken „eingefroren", obwohl sie live laufen. Animation nur im echten sichtbaren Browser prüfen.
- **Turbopack**: neu eingeführte Tailwind-Arbitrary-Utilities greifen z. T. nicht (computed 0) →
  dynamische Werte als Inline-Styles. `next build` lokal nicht parallel zum `next dev` (.next-Konflikt).
- **Push-Pflicht:** `.githooks/pre-push` blockt, wenn der jüngste Commit `PROJECT_STATE.md` nicht anfasst.
- **Lokale Dev-Helfer (dev-only):** Produktbilder fehlen lokal (liegen auf dem Prod-Volume) →
  werden im Dev vom Live-Server geholt; `DEV_UPLOADS_FALLBACK_URL` in `.env.local` überschreibbar.
  Für *lokales Hochladen* `UPLOAD_DIR` in `.env.local` auf einen Windows-Ordner setzen
  (steht aktuell auf dem Prod-Pfad `/app/uploads`). Netzwerk-/Handy-Zugriff:
  `http://<deine-IP>:3005` (IPs via `NEXT_DEV_ORIGINS` erweiterbar).

---

## ⚠️ Sicherheits-TODO (manuell)
**GitHub-PAT widerrufen**, der im Chat geteilt wurde (`ghp_…741SItH`) — GitHub →
Settings → Developer settings → Personal access tokens → Revoke. Danach neuen Token nur
noch als ENV/`gh auth login` verwenden, nie im Klartext.

---

## Git-Stand
- HEAD `8ba8d1e` gepusht, `main` synchron mit `origin`. Working Tree sauber.
- 2 lokale Homepage-Konzept-HTMLs (`homepage-*.html`) sind **gitignored** (lokale Mockups).
- Commit-Reihenfolge der Session: c1a27ab (Gruppe A) → 0964d21/9ac4ec6 (Handoff) →
  ea2528f (Dev-DX) → f0992ab (Header-Fix) → 8ba8d1e (Wortmarke groß).
