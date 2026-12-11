# Medusa Phase 7 – Customer Service / Admin Timeline

## Ziel

Phase 7 bündelt die bisher getrennten Order-Ereignisse in einer Customer-Service-Timeline auf der Admin-Order-Detailseite. Support/Admin soll auf einen Blick sehen, was mit einer Bestellung passiert ist: Order-Erstellung, Zahlung, Fulfillment, Return, Restock, Refund, Exchange, Claim und Audit-Aktionen.

## Umfang

1. **Read-only Timeline Runtime**
   - Aggregiert Ereignisse aus bestehenden Tabellen.
   - Keine neuen Side Effects und keine Statusänderungen.
   - Quellen:
     - `orders`
     - `fulfillments`
     - `return_requests`
     - `restock_records`
     - `refund_records`
     - `exchange_requests`
     - `claim_requests`
     - `audit_log`

2. **Event-Normalisierung**
   - Einheitliches Timeline-Modell mit Zeitpunkt, Typ, Titel, Beschreibung, Actor, Severity und optionalem Betrag.
   - Sortierung absteigend nach Event-Zeitpunkt.
   - Audit-Metadaten werden kompakt und ungefährlich angezeigt; Secrets werden nicht ausgegeben.

3. **Admin UI**
   - Neue Timeline-Card in der Order Detail Page.
   - Icons/Farbakzente für Payment, Fulfillment, Returns, Refunds, Exchanges, Claims und Audit.
   - Bestehende Summary-Cards bleiben erhalten.

## Nicht-Ziele

- Keine neue Migration nötig.
- Keine automatische Provider-Aktion.
- Keine Kundenseite/Telegram-Timeline in dieser Phase.

## Verifikation

- `npx tsc --noEmit`
- `git diff --check`
- `npm test`
- `npm run build`
