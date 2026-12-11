# Telegram-Kanal → dauerhafter Shop-Entwurf

**Stand 2026-11-05:** Implementierung mit PR21 als `c2c622e` ausgerollt; Migration119 ist bereits produktiv angewendet und geprüft. Import bleibt deaktiviert. Die ursprünglichen Planungsschritte unten sind historisch. Aktueller Gesamtstand und Freigabebelege: [Entwicklungsprotokoll](entwicklungsprotokoll-2026-11-05.md).

## Architektur und Grenzen

Der vorhandene Webhook `/api/telegram/webhook/[secret]` authentifiziert Konto und Telegram-Header. Kanalposts dürfen **nicht** in DM-/Lead-/Foto-Autopublish-Handler gelangen. `produkt-erstellung.ts` besitzt den getrennten privaten Admin-Fotoeingang mit dauerhaften Receipts und manueller Veröffentlichung; der Kanalimport verwendet einen eigenen Quell-/Review-Datensatz und überschreibt diesen Ablauf nicht. `neuheiten.ts` ist der getrennte ausgehende Kanalversand und bleibt unverändert.

Die Produkttabelle verlangt Preis, Währung, Zustand und Bestand. Übliche Kanal-Captions enthalten nicht alle diese Fakten. Daher zunächst dauerhafter **Importentwurf**, ohne Platzhalterprodukt. Ein geschützter Admin-Review ergänzt/bestätigt die Fakten und erzeugt atomar einen versteckten Shop-Entwurf; dessen normale Bearbeitungs-/Freigabeoberfläche übernimmt danach. Keine automatische Veröffentlichung, keine Bot-Antwort im Kanal, kein privater Bot-Review in diesem Umfang.

## Geplante Schritte (vor Implementierung)

1. Additive Migration für konto-/kanalgebundene Importentwürfe und einzeln versionierte Nachrichten. Album-ID gruppiert dauerhaft, keine Timer/In-Memory-Queues. Unique Constraints plus Transaktion/Zeilenlock schützen parallele Updates.
2. Fail-closed ENV: `TELEGRAM_CHANNEL_IMPORT_ENABLED=true`, `TELEGRAM_CHANNEL_IMPORT_CHAT_ID` (exakte negative numerische `-100…` ID) und `TELEGRAM_CHANNEL_IMPORT_ACCOUNT_ID` (exakte interne positive Kanal-Konto-ID). Username ist **keine** Autorisierung. Fehlend/ungültig bleibt deaktiviert.
3. Früher exklusiver Webhook-Zweig für `channel_post`/`edited_channel_post`, auch deaktiviert immer ohne Lead/DM-Side-Effects. DB-Fehler → 503; ACK erst nach Commit.
4. Fotos/Alben und rohe Captions dauerhaft ablegen. Edits deterministisch nach `edit_date`, Update-ID nur als Tie-Breaker; unveränderte Wiederholung idempotent. Nach Shop-Konvertierung neue/edierte Quellen nur als Review-Bedarf markieren, niemals manuelle Produktarbeit überschreiben.
5. Admin-Review mit expliziter Preis-/Währungs-/Zustands-/Bestandsbestätigung. Mindestens 60 Sekunden Ruhezeit, Versionsprüfung unter Lock, Album weiterhin als potenziell unvollständig kennzeichnen (Telegram liefert kein Album-Ende). Medien über vorhandene Telegram-Download-/Upload-Pipeline; Shop-Produkt und Bildverknüpfung mit Importreferenz gemeinsam transaktional persistieren. Storage-Orphans bei abgebrochenem Versuch möglich, aber keine doppelten Produkte.
6. Tests zuerst rot, danach Feature-/Postgres-Integrationstests, Typprüfung und gezieltes Lint. Nur wegwerfbare Test-DB; keinerlei Live-Änderung.

## Aktivierung (separates ausdrückliches Go erforderlich)

- Migration119 und Deployment wurden nach Nutzer-Go durchgeführt; die Migration ist bereits angewendet und geprüft. Für eine Import-Aktivierung bleiben eine aktuelle Backup-/Restore-Abnahme, Schema-Bereitschaft und gesonderte Freigabe erforderlich. Bei aktiviertem Import und fehlenden Tabellen antwortet der Webhook mit503, damit Telegram wiederholen kann. Bei deaktiviertem Import werden Updates dagegen bewusst quittiert und später nicht automatisch nachimportiert.
- Exakte numerische Kanal-ID unabhängig von Username verifizieren; aktives internes Webhook-Konto exakt auswählen. Keine vorgegebenen/geratenen IDs, keine ENV-Aktivierung in diesem Patch.
- Persistenten Storage und DB-Zugriffe sicherstellen; getFile/Download mit dem tatsächlich zuständigen Bot testen.
- Telegram liefert nur neue Updates, keinen historischen Kanal-Backfill. `edited_channel_post` war im früher geprüften Webhook nicht freigeschaltet. Vor Aktivierung die aktuellen allowed_updates erneut prüfen; diese Dokumentation behauptet keine erneute Live-Subscription-Abnahme.
- Im autorisierten Kanal posten dürfen gilt als Importberechtigung; einzelne Autoren lassen sich bei anonymen Kanalposts nicht verlässlich prüfen.
- Importentwürfe sind keine bereits kaufbaren Produkte. Private Bot-Benachrichtigung/-Bestätigung bleibt ausdrücklich unimplementiert; Review im Admin-Web.

## Implementierter Ablauf

- Migration `119_telegram_channel_import.sql` führt RLS-geschützte `telegram_channel_drafts` und `telegram_channel_messages` ein. Konto, exakte Kanal-ID und Album-/Nachrichten-ID sind dauerhaft gespeichert; es wird kein Token im Importdatensatz abgelegt.
- Kanalupdates werden exklusiv vor dem vorhandenen Zahlungs-/Callback-/DM-Routing behandelt. Keine Telegram-Sendefunktion und kein `produktAusFotoErstellen` im Importpfad. Wiederholte/stale Nachrichten erzeugen weder neue Entwürfe noch neue Revisionen. Album-Gruppenkonflikte rollen vollständig zurück und liefern 503; bei dauerhaft inkonsistenten Quellupdates ist eine manuelle technische Klärung nötig.
- Zugang: `/admin/produkte/entwuerfe` → **Импорт из Telegram-канала** → Originale prüfen → Fakten und Bildrechte bestätigen → **Сохранить скрытый черновик**. Der normale Produkteditor übernimmt anschließend Prüfung/Freigabe. Ein zweiter expliziter Veröffentlichungsschritt ist erforderlich. Kein privates Bot-Menü/-Review wurde ergänzt.
- Caption-Text bleibt erhalten. Nur eine eindeutig ausgeschriebene Preiszeile mit ISO-Währung (`250 EUR`, optional `Цена:`/`Preis:`/`Price:`) erzeugt einen unverbindlichen Formularvorschlag. Nackte Zahlen, `$`, mehrdeutige Tausendertrennzeichen und mehrere verschiedene Album-Captions werden nicht als Preis-/Währungsfakten übernommen. Zustand und Bestand haben absichtlich keine Vorauswahl.
- Der Importentwurf enthält zunächst **Telegram-Dateireferenzen**, keine unabhängige Offline-Kopie der Bildbytes. Erst beim bestätigten Review werden alle maximal zehn gewöhnlichen Fotos über die bestehende Download-/Storage-Pipeline übernommen. Fehlende/zu große Bilder blockieren die Shop-Konvertierung; der Import bleibt erhalten. Voraussetzung für dauerhafte Bildbytes ist der konfigurierte persistente Shop-Storage. Bei einem Netzwerk-/Storageabbruch sind verwaiste Uploadobjekte möglich; Produkt, Galerie und Quellverknüpfung committen dagegen gemeinsam oder gar nicht.
- Späte Albumelemente/Caption-Edits nach der Konvertierung markieren im Import-Review „Quelle geändert“. Sie ändern/veröffentlichen den Shop-Artikel **nicht**; manueller Vergleich und Korrektur im bestehenden Editor sind nötig. Telegram sendet keine gewöhnlichen Kanal-Löschupdates: Quelllöschung zieht Produkte nicht automatisch zurück. Unbekannte/unsupported Medien bleiben zur manuellen Klärung, ohne erfundene Bilder.
- Bei aktivem ausgehendem `neuheiten`-Broadcast können auch eigene Kanalposts als Importentwurf erscheinen; es gibt keine automatische Rückveröffentlichung oder Endlosschleife, aber eine redaktionelle Dublettenprüfung bleibt nötig. Der bestehende ausgehende Versand wurde nicht verändert.
- Deaktivierte Konfiguration quittiert Kanalupdates bewusst ohne Import. Telegram wiederholt bestätigte Updates nicht und bietet hier keinen Verlauf-Backfill. Erst nach Aktivierung neu gesendete Posts testen; alte Posts nicht als automatisch nachimportiert erwarten.

## Historische Donor-Verifikation / Grenzen

Die folgenden Ergebnisse stammen aus dem ursprünglichen älteren Arbeitsstand. Sie sind keine Verifikation der Konsolidierung auf Basis 7048774; aktuelle Nachweise stehen in `development-consolidation-20261103.md`.

- Vollständige isolierte PostgreSQL-16-Suite: **749/749 Tests in 100 Dateien**, keine Skips (319,09 s). Alle Migrationen einschließlich des damaligen Kanalimports (jetzt119) wurden nur in der wegwerfbaren Test-DB angewendet.
- Abschließender gemeinsamer Feature-Lauf mit isolierter PostgreSQL-16-DB: **14/14 Tests in fünf Dateien** (8,80 s). Die drei Datenbanktests prüfen Album-Concurrency, Duplicate-/Edit-Reihenfolge, Gruppenkonflikt-Rollback, Review-Fencing, Rollenwiderruf während Medienvorbereitung, hidden/inaktiv, parallele Konvertierung, Rollback nach Bildfehler und unveränderte Shopdaten nach Caption-Edit.
- `npx tsc --noEmit`, gezieltes ESLint (0 Fehler/0 Warnungen) und `git diff --check` erfolgreich. Kein Produktionsbuild/Live-/Telegram-Gerätesmoke als verifiziert behauptet.
- Der vorhandene `test:db`-Runner erreichte beim ersten Containerstart sein Readiness-Limit während initdb. Alternative: eigener wegwerfbarer PostgreSQL-16-Container, TCP-Readiness-Abfrage und explizite Entfernung von `DATABASE_URL` aus der Testumgebung; Container danach entfernt. Kein Eingriff in bestehende DB-/App-Dienste.
- **Testgrenze:** Der erste RED-Webhook-Test erreichte den alten Lead-Fallthrough und versuchte einmal `sendMessage` mit einem ausschließlich erfundenen Testtoken; Telegram wies ihn mit `Not Found` zurück. Kein Produktionstoken, kein erfolgreicher Versand. Danach wurden sämtliche neuen Webhook-/Medientests vor der Ausführung netzwerkgesperrt und prüfen, dass `fetch` nie aufgerufen wird. Diese unbeabsichtigte Dummy-Anfrage ist ausdrücklich keine Live-Verifikation.
