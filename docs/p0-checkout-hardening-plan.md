# P0 Checkout Hardening Plan

## Kontext

Branch: `fix/p0-checkout-hardening`

Isolierter Worktree: `/opt/workspaces/galerie-p0-checkout`

Die bestehende Fulfillment-WIP im ursprünglichen Worktree bleibt unangetastet. Da jeder Branch für sich eine lückenlose Migrationsequenz benötigt, verwendet dieses Paket die nächste Nummer 110. Beim späteren Merge werden die noch uncommiteten Fulfillment-Migrationen neu nummeriert.

Kein Push, Merge, Datenbankeingriff oder Deployment ohne ausdrückliches Nutzer-Go.

## Invarianten

### B2B-Sichtbarkeit

- `visible`: im normalen Checkout kaufbar, sofern alle übrigen Regeln erfüllt sind.
- `teaser`: ausschließlich für `b2b_verified` kaufbar.
- `hidden`: im normalen Checkout nicht kaufbar.
- Die Regel gilt vor Preisauflösung und muss durch automatisierte Regressionstests abgesichert sein.

### Checkout-Idempotenz

- Derselbe Idempotency-Key mit demselben Request erzeugt genau eine Bestellung.
- Ein sequenzieller Retry gibt dieselbe Bestellung zurück.
- Zwei parallele Requests geben dieselbe Bestellung zurück.
- Bestand, Inventory Reservation, Stock Movement, Tax Lines und Promotion Adjustments entstehen genau einmal.
- Derselbe Key mit verändertem Request schlägt geschlossen fehl.
- Post-Commit-Side-Effects laufen nur für die neu erstellte Bestellung.
- Payment-Event-Idempotenz bleibt davon getrennt und unverändert.

## Phase 1: B2B-Teaser-Checkout

1. Reine Sichtbarkeitsregel testgetrieben definieren.
2. RED für `teaser + b2b_verified` beobachten.
3. Minimalen Helper implementieren.
4. Session/Kundentyp vor der Produkt-Sichtbarkeitsprüfung laden.
5. Route auf den getesteten Helper umstellen.
6. Fokussierte Tests und TypeScript ausführen.
7. Separaten Commit erstellen.

## Phase 2: Idempotente Bestellungserzeugung

1. Migration `110_checkout_order_idempotency.sql`:
   - `checkout_idempotency_key`
   - `checkout_request_hash`
   - partieller Unique Index auf UUID-v4-Keys
   - DB-Constraint: Key und SHA-256-Hash nur gemeinsam gesetzt
2. Reale DB-Integrationstests zuerst:
   - sequenzieller Retry
   - paralleler Retry
   - Key-Reuse mit anderem Hash
   - Stornierung, Key-Freigabe und erneute Order
   - DB-Constraint gegen halbe/frei gewählte Idempotenzdaten
   - genau eine Order, ein Movement und eine Reservierung
3. Transaktionalen Helper implementieren:
   - transaktionaler Advisory Lock pro Key
   - vorhandene Order und Request-Hash prüfen
   - bei Replay `created=false`
   - bei Erstaufruf atomare Ordererstellung
   - Post-Commit-Side-Effects nur bei `created=true` und garantiert non-throwing
4. Web-Checkout:
   - serverseitig signierte Attempt-Capability ausstellen
   - Gäste an HttpOnly-Browser-Cookie, Kunden an Customer-ID binden
   - stabiler Key pro unverändertem Warenkorbversuch
   - terminale Versuche gezielt rotieren bzw. freigeben
   - Request-Fingerprint serverseitig bilden
   - statusbewussten Replay vor Bestandsvalidierung erkennen
5. Stripe-Provider:
   - Direct- und Picker-Session mit einem stabil aus der Order-ID abgeleiteten Provider-Key schützen
   - vorhandene Sessions nach `open`, `complete`, `expired` und invalid auswerten
   - Session-ID im Picker nur per `pending`-CAS einmalig speichern
   - niemals allein aufgrund des Order-Alters stornieren
   - Bestand und Checkout-Key nur bei providerseitig bestätigtem `expired` atomar freigeben
   - terminale Orders durch späte Paid-Webhooks nicht wiederbeleben
   - aktuell inaktiven Provider nicht aktivieren
6. Fokussierte DB-Tests, gesamter DB-Testlauf, TypeScript, Lint und Build.
7. Separaten Commit erstellen.

## Phase 3: Integration und Dokumentation

1. Prüfen, dass die ursprüngliche Fulfillment-WIP unberührt ist.
2. `PROJECT_STATE.md` mit verifiziertem Stand ergänzen.
3. Git-Diff auf Scope und Secret-Leaks prüfen.
4. Keine Anwendung der Migration auf Produktion.
5. Kein Push, Merge oder Deployment ohne Nutzer-Go.

## Nicht-Ziele

- keine Landingpage-Änderungen
- keine Änderung an Fulfillment, Returns oder Refunds
- keine Aktivierung von Stripe
- keine Produkt- oder Kundendatenänderung
- keine Produktionsmigration
- kein Coolify-Deployment
