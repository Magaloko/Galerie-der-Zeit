# Plan: Plattform-Betriebs- und Analyse-System

**Spec:** `docs/superpowers/specs/2026-06-24-platform-betrieb-analyse-system-design.md`
**Status:** Approved
**Datum:** 2026-06-24

## Ziel

Die Plattform wird zuerst auf ein kleines, verkaufsnahes Betriebssystem
zurückgeführt. Danach werden Artikelqualität, Tracking, Dashboards und eine
wöchentliche Analyse-Routine technisch sauber aufgebaut.

## Reihenfolge

### 1. Module verschlanken

**Core aktiv halten:**

- `produkte`
- `kategorien`
- `bestellungen`
- `kunden`
- `kontakt`
- `leads`
- `statistiken`
- `preisanalyse`
- `einstellungen`

**Optional, nur bei aktiver Nutzung sichtbar lassen:**

- `rechnungen`
- `brands`
- `coupons`
- `b2b`
- `affiliates`
- `provisionen`
- `auszahlungen`
- `newsletter`

**Vorerst zurückstellen:**

- `heros`
- `crm-pipeline`
- `crm-segments`
- `crm-flows`
- `crm-tasks`
- `journal`
- `landing`
- `loyalty`

**Umsetzung:**

- Keine geschützten Kernmodule ändern.
- Bestehende Modulschaltung unter Einstellungen -> Module nutzen.
- Danach nur noch die Kern- und optional genutzten Module in der täglichen
  Arbeit sehen.

### 2. Produkt-Pflichtdaten finalisieren

**Minimum vor Veröffentlichung:**

- Name
- Kategorie
- Preis
- Währung
- Lagerbestand
- Zustand
- mindestens ein Bild
- Kurzbeschreibung oder Beschreibung
- gültige Sichtbarkeitsentscheidung
- Veröffentlichung setzt später `visible` + `aktiv=true`
- Steuerstatus

**Profitdaten vor regulärem Verkauf:**

- Einkaufspreis
- Quelle oder Sourcing-Bezug
- Beschaffungskosten
- Zielmarge
- Mindestpreis
- Preisbegründung

**Umsetzung:**

- Erst als Readiness-Helper implementieren, nicht direkt als harte Blockade.
- Danach in Entwürfe-Queue und Produktliste sichtbar machen.
- Harte Veröffentlichungssperre erst aktivieren, wenn die Regeln live passen.

### 3. Entwurfsbestand auditieren

**Ziel:** Die 81 Entwürfe in Arbeitsgruppen teilen.

Gruppen:

- Sofort veröffentlichbar
- Foto fehlt
- Preis fehlt
- Kategorie/Attribute fehlen
- Beschreibung/SEO fehlt
- Profitdaten fehlen
- Löschen/archivieren

**Umsetzung:**

- Readiness-Auswertung für Entwürfe bauen.
- Entwürfe-Queue um fehlende Pflichtfelder erweitern.
- Batch-Aktionen nur für wirklich veröffentlichbare Artikel erlauben.

### 4. Tracking-Events definieren und absichern

**Taxonomie:**

- `product_viewed`
- `product_contact_clicked`
- `product_favorited`
- `cart_item_added`
- `checkout_started`
- `checkout_completed`
- `checkout_failed`
- `lead_submitted`
- `newsletter_subscribed`
- `search_performed`
- `category_viewed`
- `affiliate_click_received`
- `order_paid`
- `order_fulfilled`

**Umsetzung:**

- Bestehenden `/api/crm/track` Endpoint auf erlaubte Events begrenzen.
- Payload mit Zod validieren.
- Keine Roh-IP und keinen Roh-User-Agent speichern.
- Tracking-Fehler dürfen Shop, Checkout und Kontakt nicht blockieren.

### 5. Dashboard auf geldnahe Kennzahlen umbauen

**Executive-Layer:**

- Umsatz 7/30 Tage
- Rohertrag 7/30 Tage, soweit Einkaufspreise vorhanden
- Verkaufbare Artikel
- Inventarwert
- Neue Leads/Kontakte
- Checkout- oder Kontakt-Conversion
- Produkte mit Nachfrage ohne Verkauf

**Produkt-Health-Layer:**

- Entwürfe nach fehlendem Feld
- Artikel ohne Bild
- Artikel ohne Einkaufspreis
- Artikel mit negativer oder zu niedriger Marge
- Artikel mit Interesse, aber ohne Bestellung
- Artikel ohne Bewegung seit 30/60/90 Tagen

**Umsetzung:**

- Vorhandene Queries in `statistiken.ts` und `dashboard-v2.ts` erweitern.
- Keine neuen Charts ohne klare Entscheidung.
- Jede KPI bekommt Ziel, Schwelle und Aktion.

### 6. Wöchentliches Analyse-System etablieren

Jede Woche wird dieselbe Frage beantwortet:

- Welche Artikel wurden verkauft?
- Welche Artikel haben Nachfrage, aber keinen Kauf?
- Welche Entwürfe müssen veröffentlicht werden?
- Welche Preise müssen angepasst werden?
- Welche Kategorien liefern Marge?
- Welche Sourcing-Kandidaten sollen gekauft werden?
- Welche Marketingaktion wird gestartet, gestoppt oder angepasst?

**Wöchentlicher Output:**

- 5 Artikel veröffentlichen
- 5 Artikel verbessern
- 3 Preise prüfen
- 1 Sourcing-Entscheidung treffen
- 1 Marketingaktion entscheiden

## Empfohlene technische Arbeitspakete

1. `product-readiness` Helper + Tests. ✓ umgesetzt
2. Entwürfe-Queue mit Missing-Fields-Anzeige.
3. Tracking-Taxonomie in `/api/crm/track`.
4. Event-Instrumentierung auf Produktdetail, Kontakt-CTA, Warenkorb und Checkout.
5. Geldnahes Statistik-Queryset.
6. Weekly-Ops Dashboard-Sektion.

## Akzeptanz vor Implementierung

- Spec ist genehmigt.
- Core/Optional/Deferred-Modulliste ist bestätigt.
- Pflichtfelder sind fachlich bestätigt.
- Profitdaten sind bestätigt.
- Tracking-Events sind bestätigt.

Bis dahin wird keine harte Veröffentlichungssperre eingebaut.
