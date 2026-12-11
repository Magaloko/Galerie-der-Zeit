# Inbox-Dialoge loeschen

## Mehrfachauswahl und Archiv

Ergaenzt auf `feat/inbox-bulk-actions`: Checkboxen waehlen einzelne Dialoge oder alle Dialoge auf der aktuellen Seite (maximal 20). Die Aktionsleiste zeigt die Anzahl und bietet Archivieren, Loeschen und Auswahl aufheben. Im Archiv bietet sie stattdessen die Rueckkehr in Offen an; zurueckgeholte Dialoge bekommen den Status `gelesen`. Eine gemischte Auswahl in Alle verarbeitet beim Archivieren beziehungsweise Zurueckholen nur passende Status und meldet die tatsaechlich geaenderte Anzahl.

Die Auswahl ist an Suche, Filter und Seite gebunden und wird bei deren Wechsel verworfen. Fehler behalten die Auswahl fuer einen neuen Versuch. Loeschen verlangt eine gemeinsame Bestaetigung mit Namen und Anzahl; Nachrichten/Fotos, Kunden-/Bestellerhalt und Auditregeln entsprechen der Einzelaktion. Archivieren loescht keine Inhalte. Alle Aenderungen und Auditdatensaetze einer Auswahl sind atomar; geordnete Sperren vermeiden gegensaetzliche Zeilenreihenfolgen. Der Server lehnt leere, doppelte, ungueltige oder zu grosse Auswahlen und unbestaetigtes Loeschen ab.

59 Tests in neun Dateien inklusive elf echter PostgreSQL-Tests erfolgreich; TypeScript/scoped ESLint/diff-check gruen. Browser 390px mit zwei ausschliesslich synthetischen lokalen Dialogen: gemeinsame Archivierung, Rueckkehr und Loeschung geprueft; Listen/Zaehler und separater lokaler DB-Readback bestaetigt. Kein Push oder Live-Deploy. Vollstaendige Suite/Production-Build vor Freigabe weiterhin erforderlich.

Anlass: Testdialoge in der Telegram-Admin-Inbox konnten bisher nicht entfernt werden.

## Verhalten

- Papierkorb direkt an jeder Zeile und im Dialogkopf.
- Vorher namentliche Bestaetigung; Abbrechen und Escape veraendern nichts.
- Loescht den internen Dialog, seine Nachrichten, Notizen und privaten Referenzfotos.
- Kundenkonten, Produkte, Bestellungen und Provisionen bleiben erhalten. Eine urspruengliche Anfrage unter Kontakt bleibt ebenfalls erhalten, da dort Geschaeftsbelege/Provisionen verknuepft sein koennen.
- Telegram-Nachrichten beim Kunden werden nicht geloescht; der Bot sendet nichts.
- Liste, Detail, Zaehler und Admin-Ansichten werden neu validiert. Eine leere letzte Seite fuehrt zur letzten vorhandenen Seite unter Erhalt der Filter.
- Netz-/Serverfehler bleiben im Bestaetigungsfenster sichtbar; erneuter Versuch ist moeglich.

## Absicherung

Jede Server Action verlangt eine aktuelle Admin-Session, eine gueltige UUID und `confirmed=true`. Die DB-Transaktion kontrolliert die aktive Adminrolle erneut und protokolliert die Loeschung ohne Nachrichteninhalt. Nachrichten und Foto-Bytes werden durch vorhandene FK-Cascades entfernt. Entwurfsbestellungen behalten ihre Snapshots; nur `lead_id` wird NULL. Scheitert das Audit, werden Lead und Nachrichten wiederhergestellt. Wiederholte Loeschung derselben ID ist ein erfolgreicher No-op.

Keine Migration und kein Zugriff auf Telegram-/Mail-Provider erforderlich.

## Pruefung und Release

39 Tests in sieben Dateien erfolgreich, inklusive neun echter PostgreSQL-Faelle; elf Action-/UI-Tests nach dem letzten Feinschliff erneut erfolgreich. TypeScript, scoped ESLint und diff-check erfolgreich.

Browser mit lokalem SDK und `gdt_local_preview`, 390px: zwei synthetische Testdialoge angelegt, Abbrechen geprueft, nur `Local Inbox Delete Test` geloescht. `Local Inbox Keep Test` und Zaehler 1 erhalten; separater DB-Readback bestaetigt. Keine produktiven Nachrichten, Konten oder Bestellungen verwendet.

Lokal auf `feat/inbox-dialog-delete`, basiert auf der lokalen Preview-Aenderung. Kein Push nach main, kein Coolify-Deploy. Vor Live-Release sind ausdrueckliche Freigabe und die ueblichen vollstaendigen CI-/Build-Gates erforderlich.
