# Phase 20 — Case SLA / Workload Dashboard

## Ziel

Customer Service bekommt ein operatives SLA- und Workload-Dashboard: offene Cases werden nach Fälligkeit, Priorität, Alter und Owner sichtbar. Das Dashboard hilft, overdue Cases und Agent-Auslastung zu erkennen, ohne neue Automationen oder Kundenkommunikation auszulösen.

## Prinzipien

- Additiv: bestehende Case-Inbox und Detailseite bleiben kompatibel.
- Keine automatischen Eskalationen, kein Versand.
- SLA-Daten sind interne Steuerungsdaten.
- Fälligkeiten werden aus Priority/Status abgeleitet, können später manuell überschrieben werden.
- Workload basiert auf `assigned_to` gegen `sebo.benutzer`.

## Datenmodell

Erweiterung `sebo.support_cases`:

- `sla_due_at`
- `first_response_due_at`
- `last_agent_response_at`
- `escalated_at`
- `escalation_reason`

Neue View:

- `sebo.support_case_sla_dashboard`

Die View berechnet:

- `sla_state`: overdue | due_soon | on_track | waiting_customer | closed
- `minutes_until_due`
- `age_hours`
- Agent-Name/-E-Mail
- Message-/Draft-/Failed-Counts

## Runtime

Neue Query-Funktionen:

- `supportCaseSlaSummary()`
- `supportCaseSlaRows()`
- `supportCaseWorkloadRows()`
- `supportCaseAssign()`

## UI

Neue Admin Route:

- `/admin/commerce/cases/workload`

Zeigt:

- SLA KPIs
- Overdue/Due Soon Queue
- Agent Workload
- Filter nach SLA-State, Agent, Priority, Category
- Case-Link und Assign-Form

## Verifikation

- `npx tsc --noEmit`
- `git diff --check`
- `npm test`
- `npm run build`
