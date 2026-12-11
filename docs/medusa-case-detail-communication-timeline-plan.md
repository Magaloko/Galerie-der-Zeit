# Phase 18 — Case Detail / Communication Timeline

## Ziel

Persistente Support Cases bekommen eine Detailansicht mit vollständigem Kontext: Case-Daten, interne Notizen, Order-Timeline und vorbereitete Antwortbausteine.

## Prinzipien

- Additiv: Case Inbox und bestehende Order-Flows bleiben unverändert.
- Timeline ist read-only aus bestehenden Order-/Commerce-Events plus Case Notes.
- Antwortbausteine sind Vorlagen, keine automatische Kundenkommunikation.
- Jede Case-Notiz läuft weiter über bestehende Server Action und Audit Log.

## Datenmodell

Neue Tabelle:

- `sebo.support_case_reply_templates`

Seed-Vorlagen:

- payment_pending
- return_received
- refund_recorded
- exchange_update
- claim_review
- webhook_delay

## Admin UI

Neue Route:

```text
/admin/commerce/cases/[id]
```

Funktionen:

- Case-Kopfdaten.
- Status/Priority Update.
- Interne Case-Notiz.
- Case Notes Timeline.
- Order Event Timeline, falls Order verknüpft.
- Antwortbausteine nach Kategorie.
- Links zu Order, Cases, Operations, Playbooks und Events.

## Verifikation

- `npx tsc --noEmit`
- `git diff --check`
- `npm test`
- `npm run build`
