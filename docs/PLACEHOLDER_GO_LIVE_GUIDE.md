# Galerie du Temps — Placeholder- und Inhalts-Guide

Stand: 2026-06-10

Ziel: Vor Go-Live soll keine Kundin und kein Partner mehr Demo-Daten, Muster-Adressen,
alte E-Mail-Adressen oder unfertige Platzhalter sehen. Dieses Dokument ist die Karte:
wo Inhalte gepflegt werden, welche Stellen datengetrieben sind, und welche technischen
Beispiel-Placeholder im Admin bewusst bleiben duerfen.

Ergaenzend dazu gibt es die Seiten-Audit-Matrix in `docs/GO_LIVE_PAGE_AUDIT.md`.
Sie priorisiert alle Public-, Portal-, Telegram- und Operator-Seiten nach Go-Live-Risiko.

## 1. Wichtigste Admin-Stellen

### Rekвизиты / Firma / Zahlungen / Cookies

Admin-Pfad:

- `/app/einstellungen/firma`
- Spiegel: `/admin/einstellungen/firma`

Dort pflegen:

- `Название компании` → `firma_name`
- `Улица и номер` → `firma_strasse`
- `Индекс` → `firma_plz`
- `Город` → `firma_ort`
- `Страна (ISO)` → `firma_land` (fuer KZ: `KZ`)
- `E-mail` → `firma_email`
- `Телефон` → `firma_telefon`
- `Торговый реестр` → `firma_handelsregister`
- Steuer-/Registrierungsdaten
- Stripe/Connect, Cookie-Banner, Free-Shipping-Schwelle

Wirkt auf:

- Footer-E-Mail
- Kontaktseite
- Impressum / Datenschutz
- Rechnungen
- Affiliate-AGB
- Auszahlungsbeleg
- JSON-LD/SEO Organisationsdaten
- Telegram-Fehlertexte, wenn Kontakt per E-Mail genannt wird

Go-Live-Pflicht:

- `firma_email` muss gesetzt sein.
- `firma_strasse`, `firma_plz`, `firma_ort`, `firma_land` muessen gesetzt sein.
- `firma_telefon` sollte gesetzt sein, wenn Telefon/WhatsApp oeffentlich genutzt wird.

### Kontakt-Kanaele

Admin-Pfad:

- `/app/einstellungen/telegram`
- `/app/einstellungen/firma`
- je nach Kanal auch Profil-/Kontaktbereiche

Wichtige Keys/Felder:

- `whatsapp_nummer`
- `telegram_channel`
- `instagram_handle`
- `telegram.welcome.image`

Wirkt auf:

- Footer Social-Links
- Kontaktseite
- Produktdetailseite Kontakt/WhatsApp
- Telegram `/kontakt`
- Telegram Welcome-Bild

Go-Live-Pflicht:

- WhatsApp-Nummer im E.164-Stil ohne fuehrendes `+` pflegen, z.B. `77011234567`.
- Telegram-Channel ohne `@` pflegen.
- Instagram-Handle ohne `@` pflegen.

### Menue / App-Navigation

Admin-Pfade:

- `/app/einstellungen/bereiche` — globale Bereiche aktiv/inaktiv
- `/app/einstellungen/menu` — Reihenfolge, Gruppen, Namen
- `/app/menu` — persoenliche Ansicht, Tab-Bar, ausgeblendete Punkte

Dahinter:

- Modul-Registry im Code: `src/lib/app-modules.ts`
- Globale Aktivierung: `sebo.operator_module_flags`
- Globale Menue-Konfiguration: `operator_menu_config` in `sebo.affiliate_einstellungen`
- Persoenliche Operator-Prefs: `sebo.benutzer.operator_preferences`

Regeln:

- Geschuetzte Kernmodule: `einstellungen`, `produkte`, `bestellungen`.
- Diese Kernmodule koennen nicht deaktiviert werden.
- Umbenennung in `/app/einstellungen/menu` wirkt auf `/app/menu` und die untere App-Tab-Bar.
- Ausblenden in `/app/menu -> Разделы` ist nur pro Benutzer, nicht global.

Go-Live-Pflicht:

- In `/app/einstellungen/bereiche` alle nicht genutzten Module deaktivieren.
- In `/app/einstellungen/menu` Labels pruefen: keine deutschen Begriffe wie `Heros`, falls im Betrieb unerwuenscht.
- In `/app/menu` die persoenliche Tab-Bar auf die drei wichtigsten Arbeitsbereiche setzen.

### Hero / Startseite

Admin-Pfad:

- `/app/heros`
- Spiegel: `/admin/heros`

Dort pflegen:

- aktive Hero-Variante: Slider / Spotlight / Aus
- Spotlight-Text und CTA
- Slider-Hero-Bilder, Titel, Untertitel, CTAs
- Reihenfolge und Aktiv-Status

Dahinter:

- Tabelle `sebo.heros`
- Key `home_hero_variant`
- Key `home_hero_spotlight`

Go-Live-Pflicht:

- Nur final freigegebene Hero-Varianten aktiv lassen.
- Keine leeren CTA-Links.
- Mobile Hero einmal auf echtem Smartphone pruefen.

### Marketing-Texte

Admin-Pfad:

- `/app/einstellungen/marketing`

Dahinter:

- Tabelle `sebo.marketing_strings`

Typische Keys:

- Header-/Promo-Texte
- Payment-Hinweise
- Bank-/Vor-Ort-/Anzahlungs-Texte
- Telegram Welcome-Bild-Key: `telegram.welcome.image`

Go-Live-Pflicht:

- Payment-Texte auf KZ, Kaspi, Bank und Vor-Ort pruefen.
- Keine alten DE/EU-Formulierungen im sichtbaren Checkout lassen.

### Design / Branding

Admin-Pfad:

- `/app/einstellungen/design`

Dahinter:

- Tabelle `sebo.theme_settings`
- Root-CSS-Variablen via `renderThemeCssVars()`

Pflegen:

- Logo-URL
- Favicon
- Brand-Name
- Tagline
- Farben

Go-Live-Pflicht:

- Logo und Favicon im Browser pruefen.
- Farben auf Mobile pruefen, nicht nur im Desktop.

### Produkte / Kategorien / Attribute

Admin-Pfade:

- `/app/produkte`
- `/app/produkte/entwuerfe`
- `/app/kategorien`
- `/app/kategorien/[id]`

Go-Live-Pflicht:

- Entwuerfe mit Fotos versehen und aktiv setzen.
- Produkte ohne Foto bleiben mit Platzhalter-Grafik sichtbar; das ist technisch gewollt, aber fuer Go-Live inhaltlich unerwuenscht.
- Kategorie-Attribute je Kategorie pruefen.
- Slugs und SEO-Titel/Beschreibungen pruefen.

## 2. Was aktuell repariert wurde

Diese harten Platzhalter wurden entfernt oder datengetrieben gemacht:

- Footer-E-Mail liest `firma_email`.
- Kontaktseite liest `firma_email`, Adresse und Ort aus Firmen-Stammdaten.
- Datenschutz nutzt `firma_email` statt `[укажите эл. почту]`.
- Newsletter-Abgemeldet-Seite nutzt `firma_email`.
- Telegram `/kontakt` und Zahlungsfehler nutzen `firma_email`.
- Telegram Order-Cancel-Text nutzt `firma_email`.
- 1-Klick-Abmeldung (`/api/crm/do-not-contact`) nutzt `firma_email`.
- Auszahlungsbeleg nutzt Firmen-Stammdaten statt `Musterstraße 1`, `Berlin`, `hallo@...`.
- Affiliate-AGB nutzt Firmen-Stammdaten statt `[Straße]` / `[PLZ Ort]`.
- App-Menue: umbenannte Module werden jetzt auch im Ausblend-Modus angezeigt.
- Public Empty-State-Texte fuer neue Eingänge klingen nicht mehr nach Baustelle.

## 3. Verbleibende Treffer im Placeholder-Scan

Nicht jeder `placeholder=` ist ein Problem. Die meisten Treffer sind Eingabehilfen in Formularen.

### Technische Defaults, okay

- `bonjour@galeriedutemps.kz` als Fallback, wenn `firma_email` leer ist.
- `VAPID_SUBJECT=mailto:...` in `.env.example`.
- Caddy ACME-E-Mail in `Caddyfile`.
- `pk_test_placeholder` im Docker-Build-Arg, solange Stripe nicht produktiv genutzt wird.
- Produktbild-Platzhalter (`ProductPlaceholder`) fuer fehlende Bilder.

### Harmlose Formular-Beispiele, okay

- `anna@example.kz`
- `you@example.com`
- `client@example.com`
- `paypal@example.com`
- `+7 700 000 00 00`
- `050000`
- `https://...`
- `Например: ...`

Diese erscheinen nur in Eingabefeldern als Hilfetext und sind nicht gespeicherter Inhalt.

### Vor Go-Live bewusst pruefen

- Newsletter-Testmail-Feld: `test@example.com`
- Admin-Bestellung: `client@example.com`
- Telegram BotFather Token-Beispiel
- Hero-Manager Beispiele wie `/images/hero-stack-1.jpg`
- Landing-/Block-Composer Beispiele

## 4. Go-Live-Checkliste

1. `/app/einstellungen/firma`
   - Firma, Adresse, Land, E-Mail, Telefon, Registerdaten speichern.

2. `/app/einstellungen/design`
   - Logo, Favicon, Farben, Brand-Name, Tagline speichern.

3. `/app/einstellungen/marketing`
   - Alle Payment-, Header- und Promo-Texte pruefen.

4. `/app/heros`
   - Hero-Variante setzen.
   - Hero-Texte, CTAs, Bilder finalisieren.

5. `/app/einstellungen/bereiche`
   - Nicht benoetigte Module deaktivieren.

6. `/app/einstellungen/menu`
   - Gruppen-Reihenfolge, Labels und Modulnamen finalisieren.

7. `/app/menu`
   - Persoenliche Tab-Bar auf wichtigste drei Module setzen.
   - Unerwuenschte Menuepunkte pro Benutzer ausblenden.

8. `/app/produkte/entwuerfe`
   - Entwuerfe mit Fotos versehen.
   - Preise, Beschreibungen, SEO, Kategorien, Attribute pruefen.
   - Produkte aktivieren.

9. Public-Routen pruefen
   - `/`
   - `/katalog`
   - `/kontakt`
   - `/impressum`
   - `/datenschutz`
   - `/newsletter/abgemeldet`
   - ein Produktdetail `/katalog/[slug]`

10. Telegram pruefen
    - `/tg`
    - Bot `/start`
    - Bot `/kontakt`
    - Welcome-Bild
    - Admin-Mini-App, falls genutzt

## 5. Scan-Kommandos

Produktive Placeholder-Spuren:

```powershell
rg -n "bonjour@galeriedutemps\.kz|hallo@|Musterstraße|\[укажите|\[Straße\]|\[Firmenname\]|\[PLZ Ort\]|Lorem|dummy|TBD|coming soon" src Dockerfile Caddyfile .env.example -S
```

Alle Formular-Placeholder:

```powershell
rg -n "placeholder=" src -S
```

Menue-Datenquellen:

```powershell
rg -n "operator_menu_config|operator_preferences|operator_module_flags|APP_MODULES|PROTECTED_MODULE_KEYS" src -S
```

## 6. Verifikation nach Inhaltsaenderungen

Nach Code-Aenderungen:

```powershell
npx tsc --noEmit
npx vitest run
npx next build
```

Nach reinen Admin-/DB-Inhaltsaenderungen:

- Seite im Browser hart neu laden.
- Wegen 60s In-Memory-Cache bei Theme/Marketing/Firma kurz warten oder Deploy/Server neu starten.
- Public-Seiten mobil und desktop pruefen.

## 7. Nicht verwechseln

- `/app/einstellungen/module` steuert Feature-Funktionen.
- `/app/einstellungen/bereiche` steuert globale App-Bereiche.
- `/app/einstellungen/menu` steuert globale Menue-Struktur und Labels.
- `/app/menu` steuert persoenliche Ansicht, Tab-Bar und ausgeblendete Punkte.
