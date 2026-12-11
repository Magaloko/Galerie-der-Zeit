# Spec: Sourcing-Candidates / Ankaufsvorbewertung

**Author:** Codex + Mo
**Date:** 2026-06-19
**Status:** Approved
**Reviewers:** Mo (Produktauftrag: Knowledge-Pack lesen und Galerie du Temps weiterentwickeln)
**Related:** Knowledge-Pack `problems.md` #4, `workflows/purchase-sourcing.md`, `product-spec/mvp-backlog.md` Sprint 6

## Context

Im ausgewerteten Teamchat wurden wiederholt Vinted- und Willhaben-Links geteilt. Die
Ankaufentscheidung entsteht heute verteilt im Chat: Angebotspreis, Versand, Zielpreis,
Zustand und Entscheidung sind nicht als Datensatz nachvollziehbar. Das Knowledge-Pack
nennt dies als reales Problem und führt „Vinted/Willhaben-Link als Candidate speichern,
Ankaufentscheidung, Marge berechnen“ als Sprint 6 des MVP.

Galerie du Temps besitzt bereits Produkt-, Preis- und Margenlogik sowie die Operator-Seite
`/app/preisanalyse`. Es fehlt die Vorstufe vor einem Produkt: ein Fundstück, das erst
beobachtet, recherchiert, gekauft oder abgelehnt wird. Der erste Ausbau integriert diesen
Workflow in die vorhandene Preisanalyse und vermeidet automatisches Marketplace-Scraping,
solange dafür keine belastbare, erlaubte Schnittstelle existiert.

## Functional Requirements

- FR-1: Ein Administrator MUST einen Sourcing-Candidate mit Quell-URL, Titel,
  Angebotspreis, Versandkosten und erwartetem Verkaufspreis anlegen können.
- FR-2: Das System MUST die Plattform aus unterstützten URLs (`vinted`, `willhaben`,
  `instagram`) erkennen und MUST für andere Quellen `sonst` verwenden; eine manuelle
  Plattformwahl MUST die Erkennung überschreiben können.
- FR-3: Angebot, Versand und Zielverkauf MUST jeweils `KZT`, `EUR`, `USD` oder `RUB`
  verwenden können.
- FR-4: Das System MUST beim Speichern die verwendeten Wechselkurse nach KZT als
  unveränderlichen Snapshot am Candidate sichern.
- FR-5: Das System MUST Kosten, Zielpreis, erwarteten Gewinn und Marge in KZT anzeigen.
- FR-6: Ein Candidate MUST genau einen Status aus `candidate`, `researching`,
  `waiting_for_seller`, `buy_now`, `rejected`, `purchased`, `received` besitzen.
- FR-7: Ein Administrator MUST den Status eines bestehenden Candidates ändern können.
- FR-8: Die Candidate-Liste MUST neueste Einträge zuerst zeigen und MAY auf 100 Einträge
  begrenzt werden.
- FR-9: Quell-URLs MUST als externe Links in einem neuen Tab geöffnet werden.
- FR-10: Die bestehende Preisstatistik unterhalb der Sourcing-Sektion MUST unverändert
  verfügbar bleiben.
- FR-11: Mutationen MUST über die bestehende Admin-Session autorisiert und serverseitig
  mit Zod validiert werden.
- FR-12: Bei fehlender Migration MUST die bestehende Preisstatistik weiterhin rendern;
  die Candidate-Sektion MUST einen leeren Zustand statt eines Seitenfehlers zeigen.

## Non-Functional Requirements

- **NFR-S1:** Server Actions MUST `requireAdminSession()` vor jeder DB-Mutation ausführen.
- **NFR-S2:** Alle DB-Werte MUST parametrisiert geschrieben werden; Quell-URLs oder Notizen
  MUST NOT in SQL-Strings interpoliert werden.
- **NFR-A1:** Jedes Formularfeld MUST ein sichtbares Label besitzen; Fehler MUST über
  `aria-live` angekündigt werden; Submit MUST während der Mutation deaktiviert sein.
- **NFR-A2:** Interaktive Controls MUST mindestens 44 CSS-Pixel hoch sein.
- **NFR-R1:** Kurs-Snapshots MUST auch nach späteren Wechselkursänderungen dieselbe
  historische Margenberechnung liefern.
- **NFR-P1:** Die Candidate-Liste MUST mit einem einzelnen SELECT ohne N+1-Queries laden.
- **NFR-C1:** UI-Texte MUST russisch sein; Code und technische Dokumentation MAY deutsch sein.

## Acceptance Criteria

### AC-1: Candidate anlegen (FR-1, FR-3, FR-4, FR-5, FR-11)
Given ein Administrator befindet sich auf `/app/preisanalyse`
When er eine gültige URL, Titel, Angebot, Versand und Zielpreis absendet
Then wird genau ein Candidate gespeichert
And die drei Kurs-Snapshots werden gespeichert
And Gewinn und Marge werden in KZT angezeigt.

### AC-2: Plattform erkennen (FR-2)
Given keine manuelle Plattform wurde gewählt
When eine URL von `vinted.at`, `willhaben.at` oder `instagram.com` validiert wird
Then ist die Plattform jeweils `vinted`, `willhaben` oder `instagram`
And eine andere HTTPS-URL ergibt `sonst`.

### AC-3: Gemischte Währungen (FR-3, FR-4, FR-5, NFR-R1)
Given Angebot 100 EUR, Versand 10 EUR, Zielpreis 100000 KZT und Kurs 540 KZT/EUR
When die Kennzahlen berechnet werden
Then betragen Kosten 59400 KZT
And Gewinn 40600 KZT
And Marge 40.6 Prozent
And spätere Kursänderungen verändern diesen gespeicherten Candidate nicht.

### AC-4: Status ändern (FR-6, FR-7, FR-11)
Given ein Candidate im Status `candidate`
When ein Administrator den Status auf `buy_now` setzt
Then zeigt derselbe Candidate nach Revalidierung `buy_now`.

### AC-5: Ungültige Eingabe (FR-1, FR-11, NFR-A1)
Given das Candidate-Formular
When eine ungültige URL oder ein nicht positiver Angebots-/Zielpreis abgesendet wird
Then wird kein Candidate gespeichert
And eine russische Fehlermeldung wird im Formular angekündigt.

### AC-6: Migration fehlt oder DB ist nicht erreichbar (FR-12)
Given das Laden der Candidate-Liste schlägt fehl
When `/app/preisanalyse` gerendert wird
Then rendert die bestehende Preisstatistik weiter
And die Sourcing-Liste erscheint leer.

### AC-7: Autorisierung (FR-11, NFR-S1)
Given keine gültige Admin-Session
When eine Candidate-Mutation direkt aufgerufen wird
Then wird keine DB-Mutation ausgeführt
And die Action liefert einen Autorisierungsfehler.

### AC-8: Zugängliches Formular (NFR-A1, NFR-A2)
Given das Sourcing-Formular ist gerendert
When es per Tastatur durchlaufen wird
Then besitzt jedes Eingabefeld ein sichtbares Label
And alle Buttons sind mindestens 44 CSS-Pixel hoch
And der Submit zeigt seinen Pending-Zustand.

### AC-9: Liste und bestehende Analyse (FR-8, FR-9, FR-10, NFR-P1)
Given mindestens zwei Candidates mit unterschiedlichen Erstellzeitpunkten
When die Preisanalyse geladen wird
Then erscheinen die Candidates in einem einzelnen Ladezugriff neueste zuerst
And der Quell-Link öffnet mit `target="_blank"` und sicherem `rel`
And die bestehende Preisverteilung und Kategorieanalyse bleiben unterhalb sichtbar.

## Edge Cases

- EC-1: Leere oder relative URL → Validierungsfehler; kein INSERT.
- EC-2: URL mit unbekanntem Host → Plattform `sonst`, sofern HTTPS/HTTP gültig.
- EC-3: Angebot oder Zielpreis `0`, negativ, `NaN` → Validierungsfehler.
- EC-4: Versand leer → `0`; Versandwährung fällt auf Angebotswährung zurück.
- EC-5: Währungskurs fehlt → Aktion liefert generischen russischen Fehler; kein INSERT.
- EC-6: DB-INSERT scheitert → Formular zeigt generischen Fehler ohne interne DB-Details.
- EC-7: Unbekannter Status bei Status-Aktion → Validierungsfehler; kein UPDATE.
- EC-8: Zielpreis kleiner als Kosten → negativer Gewinn wird gespeichert/angezeigt;
  Entscheidung bleibt beim Team und wird nicht blockiert.
- EC-9: Sehr lange Titel/Notizen/URLs → Limits 200/2000/1000 Zeichen.

## API Contracts

Es wird kein öffentlicher fachlicher HTTP-Endpunkt eingeführt. Die Oberfläche nutzt
authentifizierte Next.js-Server-Actions, die Next.js intern per `POST /__server-action`
transportiert; dieser Pfad ist kein stabiler öffentlicher API-Vertrag.

```ts
type SourcingPlatform = "vinted" | "willhaben" | "instagram" | "flohmarkt" |
  "haendler" | "privat" | "sonst";
type SourcingStatus = "candidate" | "researching" | "waiting_for_seller" |
  "buy_now" | "rejected" | "purchased" | "received";
type Currency = "KZT" | "EUR" | "USD" | "RUB";

interface SourcingActionState {
  ok: boolean;
  fehler?: string;
}

declare function sourcingCandidateAnlegenAction(
  previous: SourcingActionState,
  formData: FormData,
): Promise<SourcingActionState>;

declare function sourcingStatusSetzenAction(
  id: string,
  formData: FormData,
): Promise<void>;
```

## Data Models

### `sebo.sourcing_candidates`

| Field | Type | Constraints |
|---|---|---|
| id | uuid | PK, default `gen_random_uuid()` |
| source_platform | text | NOT NULL, CHECK unterstützte Plattformen |
| source_url | text | NOT NULL, max 1000 via App-Validierung |
| titel | varchar(200) | NOT NULL |
| kategorie_id | integer | FK `kategorien(id)`, nullable, ON DELETE SET NULL |
| asking_price | numeric(12,2) | NOT NULL, `> 0` |
| asking_currency | varchar(3) | NOT NULL, CHECK vier Währungen |
| asking_rate_to_kzt | numeric(14,6) | NOT NULL, `> 0` |
| shipping_cost | numeric(12,2) | NOT NULL, default 0, `>= 0` |
| shipping_currency | varchar(3) | NOT NULL, CHECK vier Währungen |
| shipping_rate_to_kzt | numeric(14,6) | NOT NULL, `> 0` |
| estimated_sale_price | numeric(12,2) | NOT NULL, `> 0` |
| sale_currency | varchar(3) | NOT NULL, CHECK vier Währungen |
| sale_rate_to_kzt | numeric(14,6) | NOT NULL, `> 0` |
| status | text | NOT NULL, default `candidate`, CHECK sieben Statuswerte |
| notizen | text | nullable, max 2000 via App-Validierung |
| erstellt_von | uuid | FK `benutzer(id)`, nullable, ON DELETE SET NULL |
| erstellt_am | timestamptz | NOT NULL, default now() |
| aktualisiert_am | timestamptz | NOT NULL, default now(), Trigger |

Indexes: `(status, erstellt_am DESC)`, `(source_platform, erstellt_am DESC)`,
`kategorie_id WHERE kategorie_id IS NOT NULL`. Hard delete ist in diesem Scope nicht
vorgesehen.

## Out of Scope

- OS-1: Automatisches Scraping von Vinted/Willhaben — keine stabile autorisierte API;
  URL-Speicherung ist der sichere MVP.
- OS-2: Preisvergleich aus externen Marktdaten — eigener Integrations-Spec.
- OS-3: Automatische KI-Bewertung/Kategorieerkennung — DeepSeek-Key ist nicht garantiert;
  späterer Copilot-Schritt.
- OS-4: Candidate automatisch in ein Produkt umwandeln — eigener Workflow nach
  validierter Nutzung des Candidate-Boards.
- OS-5: Bilder/Datei-Uploads am Candidate — Medienpipeline bleibt zunächst produktgebunden.
- OS-6: Löschen oder Massenbearbeitung — für den kleinen MVP-Bestand nicht erforderlich.
- OS-7: Eigener App-Menüpunkt — Integration in `preisanalyse` hält die Navigation ruhig.
