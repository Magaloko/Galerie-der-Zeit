# Phase 17 — Customer Service Inbox / Case Layer

## Ziel

Orders, Returns, Claims, Exchanges, Payment-Failures und Webhook-Failures werden zu einer zentralen Customer-Service-Inbox gebündelt. Admins können daraus Support-Cases erstellen, bearbeiten, notieren und schließen.

## Prinzipien

- Additiv: bestehende Order-/Payment-/Return-Flows bleiben unverändert.
- Case Layer ist eine operative Support-Schicht über bestehenden Commerce-Events.
- Automatisch erkennbare offene Vorgänge erscheinen als Inbox-Kandidaten.
- Persistente `support_cases` können aus Kandidaten erstellt und danach manuell geführt werden.

## Datenmodell

Neue Tabellen:

- `sebo.support_cases`
- `sebo.support_case_notes`

Neue View:

- `sebo.customer_service_case_inbox`

Inbox-Quellen:

- persistente Support Cases
- offene Returns
- offene Exchanges
- offene Claims
- failed/cancelled Payment Provider Records
- offene Webhook Failures

## Admin UI

Neue Route:

```text
/admin/commerce/cases
```

Funktionen:

- KPIs für offene Cases, Kandidaten und dringende Fälle.
- Filter nach Kategorie, Status, Priorität und Suche.
- Case aus Kandidat erstellen.
- Status/Priority ändern.
- interne Case-Notiz speichern.

## Verifikation

- `npx tsc --noEmit`
- `git diff --check`
- `npm test`
- `npm run build`
