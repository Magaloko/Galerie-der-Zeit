# Commerce Workflow Integrity Plan

**Stand:** 2026-07-15
**Branch:** `fix/commerce-availability-reservation-expiry`
**Basis:** `main` / `c1387217`

## Ziel

Doppelverkauf und dauerhaft blockierten Bestand für GalerieDuTemps-Einzelstücke verhindern. Web, Telegram und Order-Erstellung müssen dieselbe serverseitige Availability-Regel verwenden. Abgelaufene Order-Reservations müssen payment-sicher freigegeben werden. Neue verwaiste Verkaufsflags dürfen nicht mehr über Quick-/Bulk-Aktionen entstehen.

## Ist-Risiken

1. `produkte.reserviert_bis` wird im Web- und Telegram-Checkout nicht geprüft.
2. `inventory_reservations` besitzt keinen Ablaufzeitpunkt und keinen Expiry-Worker.
3. `produkte.verkauft=true` kann direkt per Quick-/Bulk-Aktion ohne Order gesetzt werden.
4. Die eigentliche Race-Sicherheit liegt erst in `orderErstellen`; vorangehende Route-Prüfungen sind nur frühes Feedback.

## Scope

### 1. Additive Migration

- `inventory_reservations.expires_at TIMESTAMPTZ`
- partieller Index für aktive, ablaufende Reservations
- neue Order-Reservations erhalten einen expliziten Ablaufzeitpunkt
- bestehende aktive Reservations werden konservativ aus Order-/Erstellungszeit initialisiert

### 2. Transaktionale Availability

- Beim tatsächlichen Reserve-UPDATE muss gelten:
  - Produkt existiert
  - `verkauft=false`
  - kein aktiver Kurator-Hold, außer ein explizit autorisierter zukünftiger Ownership-Pfad
  - Legacy-Bestand ausreichend
  - Inventory-Level ausreichend
  - Variante aktiv und ausreichend
- Web liefert für v...[truncated]
- Die Transaktion bleibt die endgültige Quelle der Wahrheit.

### 3. Reservation Expiry

- DB-Funktion lädt abgelaufene Kandidaten begrenzt und sperrt bei Telegram zuerst die Session, danach die Order mit `FOR UPDATE`; öffentliche Web-Orders sperren direkt die Order. Konkurrierende Worker bleiben durch Status-/Reservation-Recheck exactly-once.
- Nur öffentliche idempotente Checkout-Orders oder atomar vor `pre_checkout_query` vorbereitete Telegram-Orders mit `pending` + `unpaid` und ohne bestätigte oder fortgeschrittene Zahlung dürfen ablaufen. Admin-, Lead- und Draft-Orders sind ausgeschlossen.
- Payment-Schutz prüft Orderstatus, `payment_status`, Payment-Methode/-Referenzen, Stripe-Session/-Intent, Kaspi-Referenz, Zahlungszeitpunkte und vorhandene Providerrecords.
- Freigabe stellt Produkt-, Varianten- und Location-Bestand genau einmal wieder her.
- Reservationstatus wird `expired`, Orderstatus `cancelled`, Idempotency-Key wird freigegeben.
- Geschützte Kandidaten werden nicht verändert und als übersprungen gemeldet.
- Authentifizierter Cron-Endpunkt liefert Kandidaten-, Expired-, Skipped- und Fehlerzahlen.

### 4. Telegram Payment Safety

- `pre_checkout_query` erzeugt und verknüpft die Pending-Order inklusive Inventory-Reservation atomar unter Session-Lock, bevor Telegram `ok=true` erhält.
- Die vorbereitete Order wird atomar auf `payment_method = 'telegram_payments'` gebunden; konkurrierende Stripe-/Kaspi-/andere Payment-Claims werden dadurch abgewiesen.
- Ein nach Invoice-Erzeugung gesetzter Hold oder zwischenzeitlich verbrauchter Bestand verhindert die Providerfreigabe; es kann keine Zahlung ohne reservierte Order akzeptiert werden.
- `successful_payment` claimt auch eine bereits verknüpfte Order und finalisiert sie ohne zweite Reservation.
- Die Finalisierung lockt Session vor Order und schreibt Charge-Bindung, Order-Paid-Transition, Payment-Provider-Record, Paid-Effects-Outbox und Sessionstatus atomar. Nur der aktuelle `claim_token`-Inhaber darf eine `processing`-Session finalisieren; Paid-Replays erfordern dieselbe Order und exakt passende Charge-IDs.
- Migration 112 beansprucht jede externe Providerreferenz über Stripe-Intent, Payment-Referenz, Provider-Record und manuelle Telegram-Reconciliation hinweg global und konkurrenzsicher. Eine bereits gebundene Referenz führt fail-closed zur manuellen Prüfung.
- Nicht bezahlte vorbereitete Telegram-Orders werden nach TTL zusammen mit ihrer Pending-Session freigegeben; `processing`/`paid` bleibt payment-geschützt.
- Gewinnt Expiry vor einem verspäteten `successful_payment`, werden Order und Bestand nicht wiederbelebt; der Kunde erhält den manuellen Prüfhinweis.
- Legacy-Payloads werden beim neuen Pre-Checkout fail-closed abgelehnt. Bereits belastete Legacy-Events und Sessions ohne vorbereitete Order erstellen oder bezahlen keine Order nachträglich; sie werden dauerhaft als payment-geschützte manuelle Reconciliation-Fälle gespeichert.

### 5. Sales Guard

- Das historische `verkauft`-Flag ist nur lesbar; operative Verfügbarkeit kommt aus Order und Inventory.
- Quick Toggle und Bulk-Aktion weisen `verkauft` serverseitig ab.
- Produkt-API, Telegram-Vollbearbeitung und der zentrale DB-Helper lehnen ungeprüfte Runtime-Payloads mit `verkauft` ab.
- Produkt-Neuanlage erlaubt ausschließlich den Legacy-Initialwert `false`; redaktionelle Updates bewahren bestehende historische Flags.
- Ein eigener atomarer Order-Effekt für das Legacy-Flag und ein vollständiger Assisted-Sales-Wizard sind separate Folgepakete.

## TDD-Reihenfolge

1. RED: Order-Erstellung scheitert bei aktivem Kurator-Hold.
2. GREEN: transaktionale Hold-Prüfung in `inventoryReservieren`.
3. RED: neue Reservation erhält `expires_at`.
4. GREEN: Migration und Insert-Default/TTL.
5. RED: Expiry storniert unbezahlte Pending Order und stellt Bestand genau einmal her.
6. GREEN: Expiry-Service.
7. RED: bezahlte/providergebundene Order wird nicht abgelaufen.
8. GREEN: Payment-Guards.
9. RED/GREEN: Cron-Antwort und Sales-Guard-Tests.
10. RED: Telegram-Precheckout darf bei nachträglichem Hold keine Zahlung freigeben.
11. GREEN: Session-Lock, atomare Pending-Order/Reservation und Prepared-Order-Finalisierung.
12. RED/GREEN: Telegram-TTL-Freigabe, vollständiger Web-409-Vertrag und wiederholbare Migration 111.

## Nicht-Ziele

- kein Medusa-Core-Einbau
- kein kompletter Assisted-Sales-Wizard
- keine Variantenmigration
- kein Multi-Warehouse-Transferprozess
- keine Provider-Refund-/Carrier-Integration
- keine Kaspi-Aktivierung
- kein Produktionsdeploy in diesem PR

## Release Gates

- gezielte RED/GREEN DB-Tests
- komplette Vitest-Suite
- `npx tsc --noEmit`
- `npm run build`
- `git diff --check`
- Migration auf frischer Test-DB
- unabhängiger Code Review
- PR-CI grün
- separater Merge-/Deploy-Go
