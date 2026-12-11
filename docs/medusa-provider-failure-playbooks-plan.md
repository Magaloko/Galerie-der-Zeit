# Phase 16 — Provider Webhook Retry / Failure Playbooks

## Ziel

Fehlgeschlagene Provider-/Webhook-/Payment-Ereignisse sollen nicht nur im Event Stream auftauchen, sondern mit klaren Admin-Playbooks bearbeitbar werden.

## Prinzipien

- Keine automatischen externen Provider-Retries oder Refunds.
- Playbooks sind interne Admin-Anleitungen und Resolution-Workflows.
- Bestehende Event-/Operations-Views bleiben erhalten.
- Resolution-Felder sind additiv und markieren interne Bearbeitung, ohne historische Events zu löschen.

## Datenmodell

Neue/erweiterte Strukturen:

- `webhook_events`: Retry-/Resolution-Metadaten.
- `payment_provider_records`: Resolution-Metadaten.
- `commerce_failure_playbooks`: Provider-/Event-Typ-spezifische Runbooks.
- `commerce_failure_playbook_queue`: read-only View für offene Failure-Fälle.

## Admin UI

Neue Route:

```text
/admin/commerce/playbooks
```

Funktionen:

- KPIs für offene, kritische und retry-requested Failure-Fälle.
- Filter nach Kind, Provider, Status, Severity.
- Playbook-Schritte direkt in der Tabelle.
- Webhook Retry intern anfordern.
- Webhook/Payment Failure als resolved markieren.

## Sicherheit

- `Retry anfordern` setzt nur den internen Ledger wieder auf `processing` und erhöht `retry_count`.
- Es wird kein externer Provider aktiv kontaktiert.
- `Resolved` dokumentiert die manuelle Admin-Resolution inklusive Audit Log.

## Verifikation

- `npx tsc --noEmit`
- `git diff --check`
- `npm test`
- `npm run build`
