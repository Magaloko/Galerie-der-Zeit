# Phase 19 — Case Communication Channels

## Ziel

Case Detail erhält kontrollierte Kommunikationskanäle: Admins können Nachrichtenentwürfe für E-Mail oder Telegram am Case speichern, prüfen und erst nach manueller Freigabe senden bzw. in die Sendewarteschlange legen.

## Prinzipien

- Keine automatische Kundenkommunikation.
- Jede Nachricht startet als `draft`.
- Telegram kann bei verknüpftem Customer und aktivem Bot nach Admin-Freigabe direkt gesendet werden.
- E-Mail wird als `queued`/manual_required dokumentiert, weil im Projekt kein allgemeiner transaktionaler Mail-Sender vorhanden ist.
- Jeder Sendeschritt wird am Case persistiert und in Audit Log / Timeline sichtbar.
- Placeholder- oder `.local`-E-Mails werden nicht als echte E-Mail-Ziele freigegeben.

## Datenmodell

Neue Tabelle:

- `sebo.support_case_messages`

Wichtige Felder:

- `channel`: email | telegram | whatsapp | phone | internal
- `direction`: outbound | inbound
- `status`: draft | queued | sent | failed | cancelled
- `subject`, `body`, `recipient_*`
- `sent_at`, `sent_by`
- `provider`, `provider_message_id`, `provider_response`

## Admin UI

Case Detail ergänzt:

- Nachricht als Draft erstellen.
- vorhandene Drafts / Queue / Sent / Failed anzeigen.
- Telegram-Draft freigeben und senden.
- E-Mail-Draft in manuelle Queue stellen.
- Versandstatus und Fehler anzeigen.

## Verifikation

- `npx tsc --noEmit`
- `git diff --check`
- `npm test`
- `npm run build`
