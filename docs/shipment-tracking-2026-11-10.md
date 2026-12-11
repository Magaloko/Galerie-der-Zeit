# Sendungsverfolgung — 10. November 2026

Seit21:18:52UTC nach ausdrücklichem Nutzer-Go live. Österreichische-Post-Tracking, Versandhistorie und privater Benachrichtigungsdienst sind veröffentlicht; der automatische Auftrag ist aktiv und regulär erfolgreich gelaufen. Nachweise und Grenzen unten im Live-Protokoll.

## Verhalten

Österreichische Post ist Standard. Verkäufer erfassen die Sendungsnummer einer bezahlten Bestellung in der Webverwaltung oder Telegram-Verkäuferansicht. Der offizielle Link wird automatisch erzeugt: `https://www.post.at/v2/tnt/sendungssuche?snr=…`. Andere Anbieter benötigen einen eigenen HTTPS-Link.

Status, Versanddatum, normalisierte Trackingdaten, Verkäufer sowie Vorher-/Nachher-Ereignis und dauerhafter Benachrichtigungsauftrag werden gemeinsam gespeichert. Die Kundenansicht zeigt dieselben Daten und schützt fremde Bestellungen. Bestehende vollständige Sendungen werden unterstützt; keine neue Teilversandfunktion oder automatische Post-Statusabfrage.

Der Bot sendet nach dem Datenbank-Commit privat an die bestätigte Kundenzuordnung, wenn Benachrichtigungen erlaubt sind. Gleiche Daten erzeugen keine zweite Nachricht. Korrekturen werden als solche dokumentiert und mitgeteilt. Verkäufer sehen bestätigten Versand, ausstehende Aufträge, Fehler oder fehlende Telegram-Verfügbarkeit. Bei unklarer externer Annahme bleibt der Auftrag zur manuellen Prüfung gesperrt; kein blindes erneutes Senden. Eindeutige Fehler sind kontrolliert wiederholbar.

## Technische Prüfung

Gemeinsame Schreibgrenze für Admin, Telegram und Fulfillment; vorhandene Bestandsreservierungen werden in derselben Transaktion erfüllt. Ordersperre vor Auftragsperre, eindeutiger laufender Auftrag pro Bestellung, dauerhafter Claim vor HTTP, bestätigte Empfänger-/Nachrichten-ID vor Status `sent`. Aktuelle Adminrolle und Telegrambindung werden vor Telegram-Versandaktionen erneut aus der Datenbank geprüft.

Unabhängiges Source-Review von SQL, Transaktion, Dispatcher, Retry und Oberflächen abgeschlossen. Der dabei gefundene Randfall eines expliziten Retry nach fünf Versuchen wurde behoben: sämtliche `pending`-Aufträge bleiben abarbeitbar; automatische Wiederholung von `failed` bleibt begrenzt. PostgreSQL-Regression vorhanden. Keine offenen wichtigen oder kritischen Befunde im geprüften Umfang.

89 gezielte Tests einschließlich PostgreSQL bestanden. Der abschließende Gesamtlauf bestand **1.238/1.238 Tests in175 Dateien ohne Skips**. TypeScript und Bereichslint anschließend erneut bestanden; Produktionsbuild mit Webpack abgeschlossen. Der erste parallele Gesamtlauf hatte 1.228 erfolgreiche Tests und zehn wegen des 10-Sekunden-Migrations-Setup-Timeouts nicht ausgeführte Fälle. Die drei neuen DB-Suites erlauben nun 60 Sekunden ausschließlich für den vollständigen Schemaaufbau; der anschließende Gesamtlauf lief ohne parallelen Build grün.

Chrome gegen isolierten Produktionsserver und PostgreSQL: Versand speichern, unverändert erneut speichern, Tracking korrigieren, offizieller korrigierter Link in Kundenansicht, fremde Bestellung abgefangen, explizite Providerablehnung mit erfolgreichem Retry, unklare Annahme ohne Retry, dauerhafte Anzeige nach frischem Aufruf, Webverwaltung, mobile390px- und Desktop1440px-Ansicht sowie authentifizierter/abgewiesener Cron geprüft. Die Next-Fehlerseite kann bei bereits begonnenem Streaming HTTP200 liefern; Eigentumsschutz wurde deshalb anhand der gerenderten404-Seite und fehlender fremder Bestelldaten geprüft. Datenbankabgleich: genau vier Ereignisse, erstes Versanddatum erhalten, Verkäufer dokumentiert, drei bestätigte Quittungen und ein unklarer Auftrag; genau fünf simulierte Provideraufrufe einschließlich einer Ablehnung, keine Nachricht durch identisches Speichern. Screenshots und normalisierte SHA256-Nachweise aller34 geänderten Source-/SQL-Dateien unter `docs/verification/shipping-20261110/`.

Prüfgrenzen: Telegram-SDK/Auth-Bootstrap und externe Bot-Antworten waren simuliert; serverseitige Sitzungsprüfung, Aktionen, Datenbank und Rendering liefen real. Kein nativer Telegram-Client und keine tatsächliche Zustellung an Telegram behauptet. Die Browserfixture verwendet eine separate HTTPS-Testbasis, weil der Dispatcher unsichere HTTP-Benachrichtigungslinks korrekt ablehnt. Produktive Konfiguration wurde nicht geändert.

## Vor Veröffentlichung vorbereiteter Ablauf

Stand vor dem anschließend erteilten Go: Produktion auf `3fb3497a0532be173bfd42529e7db0b280e4dd14`; keine echten Kundenmeldungen oder synthetischen Produktionsdatensätze für die Prüfung.

Nach ausdrücklicher Livefreigabe:

1. Frisches Produktionsbackup erstellen und Restore prüfen; unveränderte bisherige Migrationen nachweisen.
2. Additive Migration `sql/126_order_shipping_notifications.sql` gegen restaurierte Produktionskopie prüfen. Regulären PR-/Main-/Coolify-Rollout durchführen und Migrationsledger/RLS kontrollieren.
3. Bestehenden `CRON_SECRET` verwenden. Coolify Scheduled Task alle zwei Minuten im Anwendungscontainer: authentifizierter GET auf `http://127.0.0.1:3000/api/cron/shipping-notifications` mit Header `x-cron-secret`. Secret ausschließlich aus der Containerumgebung lesen, nicht als Klartext in Logs oder Dokumentation ablegen. Eine Aufgabe mit vorhandenem Node-`fetch` genügt; keine zusätzliche Abhängigkeit nötig. Ohne diese Aufgabe funktioniert der direkte Versand beim Speichern, automatische spätere Wiederholungen benötigen jedoch den Worker.
4. Health und authentifizierte Oberflächen rein lesend prüfen. Echte private Bot-Zustellung/native Telegram-Geräteabnahme nur mit ausdrücklich gewählter Testbestellung und Empfänger; bisher ausschließlich isolierte Fixtures und simulierte Providerantworten geprüft.

Rückfall: voriges Anwendungsimage wiederherstellen; additive Tabellen erhalten, keine historischen Ereignisse löschen. Scheduled Task beim Anwendungsrollback deaktivieren.

## Nach ausdrücklichem Go live — 10. November 2026

Der Nutzer erteilte nach der geprüften Übergabe das ausdrückliche „Go“. PR31 wurde um21:16:01UTC regulär gemergt. Live-Commit `e91a5f1ece137a4098b82fd45ca2c6908c88b58a` hat exakt den geprüften Dateibaum von `3790a740d555cd75a417e27852ef5312b70ffcbb`. Coolify4078/`dil4hljdzco6mmjkquvvgotz` erfolgreich21:18:52UTC, Container `42d3b86785aa` healthy.

- Frische Sicherung `/root/backups/galeriedutemps/shipping-20261110/sebo.dump`, SHA256 `b5605a291f25536a4ea904ad5f6b7167acc99964dea95b60847224f54303b5f2`. Restore in isoliertem PostgreSQL17 erfolgreich:89 Produkte,3 Kunden,4 Bestellungen. Migration126 auf dieser Kopie erfolgreich, neue Tabellen leer und RLS aktiv. Der erste Testport-Verbindungsversuch erfolgte während der temporären PostgreSQL-Initialisierung; mit tatsächlicher TCP-Verbindungsprüfung wiederholt und bestanden. Produktionsdaten dabei unverändert.
- Rückfallimage `rollback/galeriedutemps:shipping-before-20261110` enthält den bisherigen Live-Stand3fb3497. Sicherung und bestehende ältere Rückwege bleiben erhalten.
- Live-Datei-/Ledger-SHA sämtlicher Migrationen120–126 geprüft. Neue RLS-Tabellen, eindeutiger laufender Benachrichtigungsauftrag, Cronsecret und Bootmigration bestätigt. Vorhandene Auth-/DB-/Uploadkonfiguration sowie persistente Mounts unverändert. Initial keine Versandereignisse oder Benachrichtigungsaufträge. Authentifizierter leerer Worker HTTP200, unautorisierter Aufruf401; keine echte Nachricht ausgelöst.
- Coolify Scheduled Task24/`abkqa0mtzsc6jxn7hlofavf1`, Name `Galerie Shipping Notifications Retry`, Anwendung13, alle zwei Minuten (`*/2 * * * *`), Timeout300Sekunden. Befehl nutzt vorhandenes Node-fetch und liest `CRON_SECRET` ausschließlich zur Laufzeit. Coolify begrenzt die gespeicherte Befehlslänge auf255Zeichen; ein zu langer erster Eintrag wurde abgewiesen, anschließend kompakte Variante erfolgreich vorbereitet und nach Containerprüfung aktiviert. Erster regulärer Lauf705986 um21:20:11UTC erfolgreich beendet21:20:12UTC: alle Zähler0, keine Fehlversuche.
- Öffentliche Login-/Passwort-/Recoveryseiten und Health HTTP200, Styles geladen, Google-/Telegram-OAuthstarts mit korrekten Callbacks/PKCE/State/Nonce. Keine externe persönliche Anmeldung durchgeführt. Chrome390/1440px: bestehendes Hero mit echten Logos, Effekten, Touchscroll und Produkt-/Katalognavigation erhalten; keine Seitenfehler oder horizontaler Überlauf. Reduced Motion statisch. Screenshots im lokalen Releaseordner `output/shipping-release-20261110/`.

PR- und Main-CI: jeweils1238/1238 Tests in175 Dateien ohne Skips im normalen und Coverage-Lauf, Build und Migrations-/Schema-CI erfolgreich. Main-Testworkflow42903352267 vollständig grün. Der zusätzliche Main-Build42903352197 zeigte nach erfolgreichem Coolify-Rollout einen Turbopack-Fehler bei unverändertem `next/font/google`/SourceSans3 (`queries have exactly one entry`); derselbe Main-Build bestand im zweiten Versuch ohne jede Source-/Konfigurationsänderung. Kein zusätzlicher Rollout nötig.

Temporärer Restorecontainer und privater Laufzeitvergleich nach erfolgreichem Abgleich entfernt; Sicherung, Wiederherstellungsnachweise und Rückfallimage erhalten. Die echte private Telegram-Zustellung und native Geräteabnahme bleiben unbehauptet: Versand-/Korrektur-/Fehlerabläufe wurden vor Veröffentlichung isoliert mit realen Serveraktionen/PostgreSQL und simulierten Bot-Antworten geprüft. Live wurde keine reale Bestellung als Test versendet oder geändert.
