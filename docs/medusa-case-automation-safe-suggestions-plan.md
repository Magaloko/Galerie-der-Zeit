# Phase 21 — Case Automation Rules / Safe Suggestions

## Ziel

Customer Service bekommt interne, regelbasierte Vorschläge für nächste Aktionen. Diese Vorschläge ändern nichts automatisch und senden keine Nachrichten. Admins sehen Empfehlungen und können sie manuell anwenden oder ausblenden.

## Prinzipien

- Keine automatische Kundenkommunikation.
- Keine Provider-Aktionen.
- Jede Regel ist transparent mit Reason, Confidence und vorgeschlagener Aktion.
- Anwenden passiert nur per Admin-Klick.
- Dismiss/Apply wird auditierbar gespeichert.

## Datenmodell

Neue Tabellen:

- `sebo.support_case_automation_rules`
- `sebo.support_case_suggestion_decisions`

Neue View:

- `sebo.support_case_safe_suggestions`

Vorschlagstypen:

- `set_priority`
- `assign_owner`
- `set_status`
- `use_template`
- `next_step`

## Initiale Regeln

- Overdue urgent escalation
- Failed message follow-up
- Payment failure priority
- Return/Exchange/Claim template suggestion
- Waiting customer follow-up check
- Unassigned owner suggestion

## Runtime

Neue Query-/Action-Funktionen:

- `supportCaseSuggestionSummary()`
- `supportCaseSuggestionsListe()`
- `supportCaseSuggestionApply()`
- `supportCaseSuggestionDismiss()`

## UI

Neue Route:

- `/admin/commerce/cases/suggestions`

Zeigt:

- Suggestion KPIs
- Vorschlagsliste mit Case-Link
- Reason / Confidence
- Apply / Dismiss

## Verifikation

- `npx tsc --noEmit`
- `git diff --check`
- `npm test`
- `npm run build`
