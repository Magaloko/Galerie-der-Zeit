# Phase 23 — Case Reporting / Case Insights

## Ziel

Customer Service bekommt eine kompakte Reporting-Ebene für operative Entscheidungen: Top-Ursachen, SLA-Risiken, Kategorien, Agent Workload, Wochenverlauf und Resolution-Muster.

## Prinzipien

- Read-only Reporting.
- Keine Kundenkommunikation.
- Keine Provider-Aktion.
- Keine Status-/Case-Mutation.
- Alles aus bestehenden Case-, SLA-, Suggestion- und Resolution-Daten ableiten.

## Datenmodell

Neue Views:

- `sebo.support_case_insights_summary`
- `sebo.support_case_category_insights`
- `sebo.support_case_weekly_insights`
- `sebo.support_case_agent_insights`
- `sebo.support_case_resolution_insights`

## Runtime

Neue Funktionen:

- `supportCaseInsightsSummary()`
- `supportCaseCategoryInsights()`
- `supportCaseWeeklyInsights()`
- `supportCaseAgentInsights()`
- `supportCaseResolutionInsights()`

## UI

Neue Route:

- `/admin/commerce/cases/insights`

Zeigt:

- KPI Summary
- Kategorie-Risiken
- Agent-Insights
- Resolution-/Root-Cause-Muster
- Wochenverlauf

## Verifikation

- `npx tsc --noEmit`
- `git diff --check`
- `npm test`
- `npm run build`
