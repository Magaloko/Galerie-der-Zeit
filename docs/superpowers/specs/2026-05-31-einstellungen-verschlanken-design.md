# Einstellungen-Seite verschlanken — Design-Spec

> Erstellt 2026-05-31 (Brainstorming). Status: **freigegeben, Plan ausstehend**.
> Betrifft die geteilte Einstellungs-Seite (`/admin/einstellungen`, gemirrort nach `/app/einstellungen`).

## 1. Problem & Ziel

Die Einstellungs-Seite ist überladen: **9 große Kachel-Links** (`SettingsLink`, p-4, 18px-Serif-Titel +
italic-Desc) — auf Mobil 1-spaltig → riesiger Stapel — plus das stets ausgeklappte **4-Sektionen-
`EinstellungenFormular`** (Данные компании / SEPA / Stripe / Cookie). Alles hat dasselbe visuelle
Gewicht, obwohl vieles **nur einmal** eingestellt wird. Zusätzlich nutzt die Seite noch Shop-Tokens
(`vintage-gold/espresso/dust/white/sand`) statt der App-Tokens.

**Ziel:** Die Seite verschlanken und nach Häufigkeit priorisieren — häufig Gebrauchtes kompakt oben,
Einmal-Konfiguration zurückgestuft (eingeklappt bzw. eigene Unterseite). Beim Umbau auf App-Tokens
vereinheitlichen.

### Entscheidungen aus dem Brainstorming
- Richtung **B** (häufig oben, Einmal-Konfig eingeklappt).
- Aufteilung **„Zugang + Module/System oben"**.
- Firmen-Formular → **eigene Unterseite**.
- Kacheln → **kompakte Zeilen** (Icon · Titel · Chevron), App-Tokens, `<details>` ohne JS.

## 2. Nicht-Ziele

- Keine Änderung an den Ziel-Seiten selbst (design/marketing/ki/telegram/system/module/benutzer,
  b2b, affiliates) — nur die Index-Seite + das Verschieben des Formulars.
- Keine Änderung am `EinstellungenFormular`-Inhalt/Logik (nur Verschiebung auf die Firma-Unterseite).
- Kein Refactor der Mirror-Mechanik; neue Unterseite folgt dem bestehenden Mirror-Muster.

## 3. Zielstruktur der Index-Seite

`src/app/(admin)/admin/einstellungen/page.tsx` neu (App-Tokens: coral/ink/ink-soft/paper/bone/line):

1. **Header** — Coral-Eyebrow „✦", Ink-Serif-Titel „Глобальные настройки", Ink-soft-Subtitle.
2. **`EmailHealthBanner`** — unverändert, bleibt oben (bedingter Alert).
3. **Sichtbar · „Доступ и права"** — `.settings-list`-Karte mit 3 `SettingsRow`:
   - Администраторы → `{base}/einstellungen/benutzer`
   - B2B-клиенты → `{base}/b2b` (+ optionaler Offen-Badge aus `adminBadgeCounts().b2b_pending`)
   - Партнёры → `{base}/affiliates`
4. **Sichtbar · „Система"** — `.settings-list`-Karte mit 2 `SettingsRow`:
   - Модули → `{base}/einstellungen/module`
   - Системное состояние → `{base}/einstellungen/system`
5. **Eingeklappt · `<details>` „Настройка сайта · однократно"** — `<summary>` als Zeile (Icon + Label
   + ▾), aufgeklappt eine `.settings-list` mit 5 `SettingsRow`:
   - Дизайн сайта → `{base}/einstellungen/design`
   - Маркетинговые тексты → `{base}/einstellungen/marketing`
   - ИИ · DeepSeek → `{base}/einstellungen/ki`
   - Telegram-бот → `{base}/einstellungen/telegram`
   - Реквизиты · оплата · cookies → `{base}/einstellungen/firma` (neue Unterseite)
   - `<details>` ist server-gerendert, ohne Client-JS bedienbar; standardmäßig zugeklappt.

## 4. Neue Unterseite `/einstellungen/firma`

- **Erstellen:** `src/app/(admin)/admin/einstellungen/firma/page.tsx` — übernimmt aus der heutigen
  Index-Seite das Laden (`systemEinstellungenLaden()`, `getStripeConfig()`, `stripeSdkVerfuegbar()`)
  und rendert `<BackLink href={base+"/einstellungen"}>Настройки</BackLink>` + Header + das
  **unveränderte** `EinstellungenFormular`. `metadata.title = "Реквизиты и оплата"`,
  `dynamic = "force-dynamic"`.
- **Mirror:** `src/app/app/(modules)/einstellungen/firma/page.tsx` — Re-Export nach bestehendem
  Muster der Geschwister (design/marketing/…) verifizieren und identisch anlegen.
- Der `EinstellungenFormular`-Import wird von der Index-Seite auf die Firma-Seite verschoben.

## 5. Neue Bausteine

- **`SettingsRow`** (`src/components/einstellungen/settings-row.tsx`, Server-Component, nur
  `next/link`): Props `{ href, icon, title, desc?, badge? }`. Rendert eine Zeile: Coral-Icon (klein) ·
  Titel (sans 14px ink) · optional einzeilige Desc (ink-mute, truncate) · rechts Chevron oder Badge.
  min-height ~52px, `touch-action:manipulation`.
- **`.settings-list`** (globals.css): Karten-Container (`bone`/`#fff` Fläche, `1px line`,
  `radius-app`), Kinder durch `1px line`-Trenner getrennt; `.settings-row`-Hover dezent
  (`paper-warm`). Token-getrieben.
- **Label-Stil** wiederverwenden: kleine Uppercase-Section-Labels (`.eyebrow-mute`-artig,
  ink-mute, letter-spacing) — bestehendes Muster.

## 6. Architektur / Isolation

- Index-Seite wird reine Navigations-/Übersichtsseite (kürzer, fokussiert).
- Das schwergewichtige Formular bekommt eine eigene, ruhige Route (klare Verantwortungstrennung).
- `SettingsRow` ist die einzige neue, wiederverwendbare Komponente; die `.settings-list` lebt zentral
  in globals.css (eine Quelle der Wahrheit, beide Flächen).
- Responsiv: einspaltige Settings-Liste auf Mobil **und** Desktop (gängiges Settings-UX, max-w-2xl).

## 7. Verifikation

- `npx tsc --noEmit` + `npx next build` grün.
- **Live** nach Deploy: `/app/einstellungen` bei 430px (kurze Seite, 2 sichtbare Gruppen, `<details>`
  zu-/aufklappbar, Firma-Zeile führt auf Unterseite, App-Tokens — coral/ink, kein gold/espresso) und
  `/admin/einstellungen` Desktop. Firma-Unterseite rendert Formular + funktionierender BackLink +
  „Сохранить все настройки" speichert weiterhin.
- Gegen-Check zur Brainstorm-Richtung B (häufig oben, Einmal-Konfig eingeklappt).

## 8. Offene Detail-Punkte für die Plan-Phase

- Exaktes Mirror-Muster der `/app/(modules)/einstellungen/*`-Geschwister prüfen und für `firma`
  identisch übernehmen (Re-Export vs. eigene Datei).
- B2B-Offen-Badge: ob `adminBadgeCounts()` hier sinnvoll geladen wird (1 zusätzlicher Query) oder
  der Badge zunächst entfällt (YAGNI; im Plan entscheiden).
- Icon-Auswahl je Zeile aus den bereits importierten lucide-Icons übernehmen.
