# P0-Plan: Atomare Draft→Order-Konvertierung

Stand: 2026-07-13

## Zielinvarianten

1. Ein Draft verweist nach erfolgreicher Konvertierung auf exakt eine Order.
2. Sequenzielle und parallele Wiederholungen geben dieselbe Order zurück.
3. Order, Items, Inventory-Reservations, Tax-/Promotion-Datensätze und Draft-Link committen gemeinsam oder gar nicht.
4. `variant_id`, Sales Channel, Shipping Option und Price List bleiben unverändert erhalten.
5. Leere, fehlende oder stornierte Drafts erzeugen keine Order.
6. Stale oder concurrent Cancellation kann `converted` und den Order-Link nicht überschreiben.
7. Notifications und Cache-Revalidation starten erst nach erfolgreichem Commit.

## Umsetzung

1. Reale PostgreSQL-Integrationstests gegen die wegwerfbare PostgreSQL-16-Test-DB ergänzen.
2. Den bestehenden Order-Aufbau in eine `PoolClient`-gebundene Funktion extrahieren.
3. `draftOrderZuOrder()` in genau einer Transaktion ausführen:
   - Draft per `SELECT ... FOR UPDATE` sperren
   - terminalen Zustand idempotent behandeln
   - Items im selben Snapshot lesen
   - Order und alle abhängigen Datensätze mit demselben Client anlegen
   - Draft atomar auf `converted` setzen und verlinken
4. Post-Commit-Side-Effects erst nach erfolgreichem Transaktionsabschluss auslösen.
5. Sequenziellen Retry, Parallelrace, Late-Rollback und Commerce-Context verifizieren.
6. Vollsuite, TypeScript, ESLint, Build und unabhängigen Review ausführen.

## Nicht-Ziele

- keine produktive Migration
- kein Deploy, Push oder Merge
- keine Änderung an Draft-UI oder Preisberechnung
- keine automatische Konvertierung stornierter Drafts

## Abnahme

- vollständige DB-Suite mit 0 Skips grün
- exakt eine Order und eine Inventory-Reservation pro erfolgreichem Draft
- keine Bestandsänderung bei fehlgeschlagener Konvertierung
- Arbeitsbaum thematisch sauber und lokal committed
