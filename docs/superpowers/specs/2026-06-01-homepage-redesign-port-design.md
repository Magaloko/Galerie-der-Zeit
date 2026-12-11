# Homepage-Redesign-Port — Design-Spec

> Erstellt 2026-06-01. Brainstorming-Ergebnis. Ziel: das statische Modern-Luxe-
> Konzept `homepage-redesign.html` / `homepage-concept-mobile.html` (Repo-Root,
> untracked) als echte React-Startseite umsetzen.

## Kontext / Ausgangslage

- **Live-Home** = `src/app/page.tsx` (Root, NICHT in `(public)`). Aktueller Stand
  ist ein älteres „Editorial v3"-Design: `HeroLogoSpotlight` (Logo-Spotlight-Reveal)
  + `LuminaShowcase` (WebGL-Slider) + `ManifestoSection` + `FeaturedCollection`
  (1 Hero + 3) + `CuratedEditions` (Journal auf Cobalt) + `TestimonialSection` +
  `CTABanner` (Cobalt, „Galerie besuchen").
- **Konzept** (2 HTML-Mockups) zeigt eine **andere** Struktur und Modern-Luxe-Optik
  (hell, Coral-Akzent, Italiana/Cormorant). Header/Footer/Mobile-Menü des Konzepts
  sind bereits live (`SiteHeader`/`SiteFooter`/`MobileDrawer` wurden in `0a89577`
  auf genau dieses Hell umgestellt) → **Port betrifft nur den `<main>`-Inhalt**.
- **Design-Tokens** existieren bereits in `globals.css` (`@theme`) und entsprechen
  exakt den Konzept-Werten: coral `#E8703A`, paper `#F5F1EA`, bone `#FAF7F1`,
  ink `#0F1430`, line `#D9D3C5`, cobalt `#1B2566` / cobalt-deep `#141A4D`.
  **Kein neues Token nötig.**

## Ziel

Faithful Port (Ansatz A): `page.tsx`-`<main>` auf die 7 Konzept-Sektionen umbauen,
echte Daten wo vorhanden, frische/umgeschriebene `home/*`-Komponenten exakt nach
Mockup. Animation über den vorhandenen `useScrollAnimation`-Hook (Fade-in wie
Konzept), ohne GSAP-Overhead in den neuen Sektionen.

## Sektionsreihenfolge (`<main>`)

`Hero → Manifest → CuratedSelection → AtelierBand → JournalTeasers → Testimonials → NewsletterSignup`

Unverändert: Landing-Builder-Override-Branch (`landingStartseite()` hat Vorrang) und
die Shell (`SiteHeader` / `SiteFooter` / `MobileTabBarServer` / `ChatWidget` /
`CookieBanner`).

## Komponenten-Plan (`src/components/home/`)

| Sektion | Aktion | Daten | Detail |
|---|---|---|---|
| **Hero** | restyle/ersetzen; Reuse-Kandidat `hero-editorial.tsx` (während Planung prüfen, ob es 1:1 passt — sonst neu) | `marketing_strings home.hero.*` (bereits in `page.tsx` gefetcht) | Full-Bleed BG-Bild/Video + Gradient-Overlay, Eyebrow (mono), Italiana-H1 „Galerie / du Temps", serif-italic Subhead, 2 CTAs (coral primär → `/katalog`, outline sekundär → `/about` bzw. `#manifest`/`/assistent`) |
| **Manifesto** | `manifesto-section.tsx` umschreiben | **statisch** RU | 5/7-Grid, Eyebrow „Философия", Titel „Антиквариат — это не просто вещи", 2 Absätze (Konzept-Copy) |
| **CuratedSelection** | **neu** (`curated-selection.tsx`), ersetzt `FeaturedCollection` auf Home | `featuredProdukte(8)` (real, schon gemappt) | Header: Eyebrow „Избранное" + Titel „Текущая подборка" + „Весь каталог"-Link. Grid `grid-cols-2 md:grid-cols-3 lg:grid-cols-4`, Karte = aspect-[4/5] Bild + Eyebrow-Kategorie + serif-Titel (coral-hover) + Preis + Era-Zeile. `ProductImagePlaceholder` (aus `featured-collection.tsx` extrahieren/teilen) für `image===null`. Outline-Button „Показать весь каталог" → `/katalog`. Karten verlinken `/katalog/[slug]`. |
| **AtelierBand** | **neu** (`atelier-band.tsx`) | `marketing_strings home.atelier.*` + Fallback | Cobalt-deep, 2-Col (Bild links / Text rechts auf Desktop), Eyebrow + Titel + Body + Coral-Border-Blockquote |
| **JournalTeasers** | **neu** (`journal-teasers.tsx`), ersetzt `CuratedEditions` auf Home | `veroeffentlichtePosts(3)` (real, `db/journal.ts`) | paper-warm, Header „Журнал / Истории вещей" + „Все статьи" → `/journal`. 3 Cards (aspect-16/10 Cover + Datum-Eyebrow + serif-Titel coral-hover) → `/journal/[slug]`. **Leer (0 Posts mit Cover) → Sektion gar nicht rendern.** |
| **Testimonials** | `testimonial-section.tsx` umschreiben | `marketing_strings home.testimonial.*` + Fallback | zentriertes serif-italic Zitat + Autor + Meta + 3 Dots (erster coral) |
| **NewsletterSignup** | **neu** (`newsletter-signup.tsx`, Client) ersetzt `CTABanner` auf Home | echtes `POST /api/newsletter/subscribe` | bone-bg, zentriert, Titel „Будьте первыми" + Subtext, E-Mail-Form mit Success-/Error-State (kein `alert`/Demo), Hinweiszeile |

### Entfällt von der Home (Imports raus aus `page.tsx`)
`HeroLogoSpotlight`, `LuminaShowcase`, `FeaturedCollection`, `CuratedEditions`,
`CTABanner`. Datei-**Löschung** nur, wenn `grep -r` bestätigt, dass die Komponente
home-only ist (keine anderen Importe). Sonst Datei stehen lassen, nur nicht mehr
importieren. `ProductImagePlaceholder` wird aus `featured-collection.tsx` in ein
geteiltes Modul gezogen, falls `FeaturedCollection` gelöscht wird.

## marketing_strings — neue/genutzte Keys

Bereits gefetcht (Hero): `home.hero.background_url`, `home.hero.background_poster`,
`home.hero.eyebrow`, `home.hero.h1_oben`, `home.hero.h1_unten`, `home.hero.subhead`,
`home.hero.cta_primary`, `home.hero.cta_secondary`.

**Neu hinzuzufügen zum Fetch in `page.tsx`:**
- `home.atelier.eyebrow` (Fallback „Ателье")
- `home.atelier.title` (Fallback „Ручной отбор")
- `home.atelier.body` (Fallback Konzept-Absatz)
- `home.atelier.quote` (Fallback „«Мы находим то, что невозможно воспроизвести»")
- `home.atelier.image` (Fallback lokales `/images/*`-Asset)
- `home.testimonial.quote` (Fallback Konzept-Zitat)
- `home.testimonial.author` (Fallback „Анна К.")
- `home.testimonial.meta` (Fallback „Алматы · Постоянный клиент")

Alle mit Fallback auf den Konzept-Text, wenn der Key leer/fehlt. (Optional: diese
Keys im Admin-„Маркетинг"-Formular ergänzen — separater Folge-Strang, nicht Teil
dieses Ports; Fallbacks sorgen für sofort korrekte Anzeige.)

## Querschnitt / Constraints

- **Animation:** vorhandener `useScrollAnimation`-Hook (`data-animate` Fade-in).
  `prefers-reduced-motion` muss respektiert werden (Hook während Planung prüfen).
- **Bilder:** **KEINE Unsplash-URLs** — `next.config`/CSP erlauben die Hostnames
  nicht (vgl. früherer Unsplash→`/images`-Fix). Echte DB-Bilder via `next/image`
  (`hauptbild_url`, `cover_bild_url`). Statische Hero-/Atelier-Fallback-Bilder als
  lokale `/images/*`-Assets (vorhandene prüfen/neu ablegen).
- **i18n:** Copy RU (Primärsprache). `marketing_strings` sind locale-aware
  (`getMarketingStrings(keys, locale)`).
- **Tokens:** ausschließlich `globals.css`-CSS-Vars, exakt die Konzept-Werte.
- **Radius:** Web/Shop = scharf (`--radius-vintage:2px` / `--radius-card:4px`) — passt
  zum Konzept (`rounded-vintage`/`rounded-card`).

## Out of Scope (bewusst)

- Header/Footer/Mobile-Menü (bereits Modern-Luxe live).
- Admin-Formular-Felder für die neuen `marketing_strings`-Keys (Fallbacks reichen
  fürs Rendern; UI-Pflege separat).
- Testimonials-Tabelle / Reviews-CRUD (keine Datenquelle vorhanden — verworfen).
- LuminaShowcase/WebGL (entfällt komplett auf der Home).
- Restliche Shop-Seiten (about/instagram/kategorien/quiz, Produkt-Detail-Feinschliff)
  — eigener Strang.

## Verifikation (Definition of Done)

- `npx tsc --noEmit` grün, `npm run lint` 0 Fehler, `npx next build` grün.
- Dev-Server `:3005`: alle 7 Sektionen rendern, Desktop + Mobile (430px) ohne
  Overflow; Reihenfolge wie Mockup; Coral-Akzent + Hover-States sichtbar.
- Echte Daten greifen: Curated zeigt echte Produkte (Placeholder bei fehlendem
  Bild), Journal echte Posts (oder Sektion ausgeblendet bei leer), Newsletter-Form
  postet real und zeigt Success.
- Vorher/Nachher-Screenshot zur Bestätigung, **dann** Commit + Push (Coolify-Deploy).
