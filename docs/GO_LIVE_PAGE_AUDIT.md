# Galerie du Temps — Go-Live Page Audit

Stand: 2026-06-10

Ziel: Alle Seiten vor dem Go-Live auf Umsatz, Vertrauen, Navigation, Mobile,
SEO und sichtbare Platzhalter prüfen. Diese Datei ist die Arbeitsmatrix fuer
die naechsten Fix-Wellen; die konkrete Pflegeanleitung steht in
`docs/PLACEHOLDER_GO_LIVE_GUIDE.md`.

## Bewertungslegende

- **P0**: blockiert Go-Live oder Kaufvertrauen.
- **P1**: sichtbar fuer Kunden/Partner oder relevant fuer SEO/Conversion.
- **P2**: interne Ergonomie, Nice-to-have oder separat planbar.
- **OK**: in dieser Welle kein Code-Fix noetig, aber beim Content-Fill pruefen.

## Public Shop und Kaufpfad

| Flaeche | Routen | Status | Naechster Check |
|---|---|---:|---|
| Startseite | `/` | P1 | Hero, CTA, sichtbarer naechster Abschnitt, mobile First View, finale Bilder |
| Katalog | `/katalog`, `/kategorien/[slug]`, `/brand/[slug]` | P1 | Produktfotos, leere Kategorien, Filter/Sortierung, Canonicals, Sitemap |
| Produktdetail | `/katalog/[slug]` | P0 | Kauf-/Kontakt-CTA, Preis/Waehrung, Bestand, Foto-Fallback, JSON-LD |
| Content | `/journal`, `/journal/[slug]`, `/instagram`, `/quiz` | P1 | Navigation, sichtbare Leerzustaende, Sitemap, keine Baustellentexte |
| Landing Pages | `/lp/[slug]` | P1 | Nur veroeffentlichte Seiten, CTA-Ziele, SEO-Titel, Canonical |
| Warenkorb | `/warenkorb`, `/wunschliste` | P0 | Keine Indexierung, leere Zustaende, Checkout-Link, Mobile Bottom-Spaces |
| Checkout | `/checkout/*` | P0 | Kaspi/Bank/Vor-Ort-Texte, KZ-Kontext, Fehlertexte mit `firma_email` |
| Kontakt/Rechtliches | `/kontakt`, `/impressum`, `/datenschutz` | P0 | Firma, Adresse, E-Mail, Telefon, DSGVO/KZ-Text, keine Platzhalter |

## Kunden, Affiliate und Telegram

| Flaeche | Routen | Status | Naechster Check |
|---|---|---:|---|
| Kundenportal | `/kunde/*` | P1 | Login/Registrierung, Sammlung, Bestellungen, Passwortflows, noindex |
| Affiliate | `/affiliate/*` | P1 | Mobile Layout, AGB-Firmendaten, Stripe-Hinweise, Auszahlungstexte |
| Telegram Mini-App | `/tg/*` | P1 | Kontakt-E-Mail, Dark Mode, Warenkorb, Produktdetail, Bot-Welcome |
| Telegram Admin | `/tg/admin/*` | P2 | Nur konkrete Touch- und Dark-Mode-Probleme anfassen |

## Operator und Admin

| Flaeche | Routen | Status | Naechster Check |
|---|---|---:|---|
| Operator Home/Menu | `/app`, `/app/menu` | P1 | Umbenannte Module, Tab-Bar, versteckte Module, Badges |
| Klassik Admin | `/admin/*` | P1 | Mirror-Verhalten zu `/app`, keine veralteten Labels |
| Einstellungen | `/app/einstellungen/*` | P0 | Firma, Design, Marketing, Bereiche, Menu, Telegram, KI-Key |
| Produktpflege | `/app/produkte/*` | P0 | Entwuerfe, Fotos, SEO-Felder, Kategorien, Attribute, Aktivierung |
| CRM/Leads | `/app/leads`, `/app/kontakt`, `/app/crm/*` | P1 | Empty States, DNC, E-Mail-Texte, keine Demo-Adressen |

## Bereits in dieser Welle repariert

- Sitemap deckt jetzt zusaetzlich `/journal`, `/instagram`, `/quiz`,
  veroeffentlichte Journal-Posts, aktive Brand-Seiten und veroeffentlichte
  Landing Pages ab.
- `/brand/[slug]` und `/lp/[slug]` setzen jetzt dynamische Canonicals.
- Die vorhandene Placeholder-Anleitung bleibt die Quelle fuer Admin-Pflege und
  wurde mit dieser Audit-Matrix gekoppelt.

## Offene Fix-Wellen

1. **Content-Fill im Admin**: Firma, Design, Marketing, Hero, Menue, Produkte.
2. **Public Smoke**: Desktop + Mobile fuer Start, Katalog, Detail, Warenkorb,
   Checkout, Kontakt, Journal, Instagram.
3. **Auth Smoke**: `/app`, `/admin`, Kunde, Affiliate, Telegram mit echten Rollen.
4. **Rest-Placeholder-Scan**: technische Beispiele stehen lassen, sichtbare
   Demo-Texte entfernen.
5. **Separate Technikthemen**: Affiliate-Stripe-Stub, `_eur`-Namensfalle,
   Telegram-Dark-Mode-Luecken.

## Scan-Kommandos

```powershell
rg -n "bonjour@galeriedutemps\.kz|hallo@|Musterstraße|\[укажите|\[Straße\]|\[Firmenname\]|\[PLZ Ort\]|Lorem|dummy|TBD|coming soon" src Dockerfile Caddyfile .env.example -S
rg -n "export const metadata|generateMetadata|alternates|canonical|robots" src/app -S
rg -n "operator_menu_config|operator_preferences|operator_module_flags|APP_MODULES|PROTECTED_MODULE_KEYS" src -S
```
