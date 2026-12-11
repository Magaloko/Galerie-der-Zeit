# Phase 15 — Order Operations Quick Actions

## Ziel

Das Phase-14-Cockpit soll nicht nur Tasks anzeigen, sondern häufige operative Schritte direkt aus der Arbeitsliste auslösen.

## Prinzipien

- Keine automatischen Provider-Auszahlungen oder externen Side Effects.
- Quick Actions sind Admin-Server-Actions mit Session-Check, Audit Log und Revalidation.
- Bestehende Detailseiten bleiben die vollständige Bearbeitungsoberfläche.
- Cockpit-Actions sind bewusst kleine, reversible bzw. bekannte Admin-Schritte.

## Quick Actions

Direkt im Cockpit verfügbar:

- Payment als bezahlt markieren.
- Fulfillment manuell erstellen.
- Tracking speichern.
- Webhook als verarbeitet markieren.
- Return als empfangen markieren, optional mit Restock.
- Refund Record manuell erfassen.
- Restock für Return auslösen.
- Exchange Status aktualisieren.
- Claim Status aktualisieren.

## Dateien

- `src/app/(admin)/admin/commerce/operations/actions.ts`
- `src/app/(admin)/admin/commerce/operations/operation-quick-actions.tsx`
- `src/app/(admin)/admin/commerce/operations/page.tsx`

## Verifikation

- `npx tsc --noEmit`
- `git diff --check`
- `npm test`
- `npm run build`
