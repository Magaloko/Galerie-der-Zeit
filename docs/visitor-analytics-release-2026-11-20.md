# CRM-Besuchsstatistik und Google Analytics: Veröffentlichung

Stand: 2026-11-20 13:10 UTC. Nutzerfreigabe: „freigegeben ! veröffentlichen crm und google analytics“.

PR [54](https://github.com/Magaloko/GalerieDuTemps/pull/54) wurde mit Merge e83a664c365bd5614ca979fe732b4e98b17c5e89 veröffentlicht. Der geprüfte Quellstand 04ad2302955fe79be4e0a4b0e165efb0cbe7b50e und der Merge haben denselben Git-Tree 09899698b847550cb4d9bcb983a0de81c5461b5e.

Coolify-Deployment 4225 (qflmyhcrmek5schl7xdbz78r) endete am 20.11.2026 um 13:02:19 UTC erfolgreich. Container b60cbaf835d6 ist healthy und verwendet das Image mit dem vollständigen Merge-Hash. NEXT_PUBLIC_GTM_ENABLED=true ist als Build- und Runtime-Variable gesetzt; die ausgelieferte Seite bestätigt googleEnabled=true. Dies ist die einzige neue Konfiguration; die übrigen Umgebungswerte und Mounts sind unverändert.

## Verfügbar

- Web-CRM: `/admin/statistiken`, alternativ `/app/statistiken`; Telegram-CRM: `/tg/admin/statistik`.
- Tägliche Besucher, Sitzungen, Seitenaufrufe, Seiten und Quellen; Zeiträume 7/30/90 Tage; verfügbare, verifiziert zugeordnete Kontakte. Telefonnummern sind nur sichtbar, wenn sie bereits vorliegen.
- GTM-KMGPBKCG mit GA4 G-G5Z609J0FT lädt nach Analyse-Einwilligung. Kein Google-Laden vor Zustimmung oder nach Ablehnung; Widerruf stoppt weitere Seitenmessung. Private und Telegram-Seiten sowie Query-/Hash-URLs werden ausgeschlossen. Keine Kontaktidentitäten in Google-Ereignissen.

## Verifikation

Main Build [44739966133](https://github.com/Magaloko/GalerieDuTemps/actions/runs/44739966133) und Tests [44739966082](https://github.com/Magaloko/GalerieDuTemps/actions/runs/44739966082) erfolgreich: 1566 Tests in 230 Dateien, einschließlich Coverage-Wiederholung; Migrations-/Schema-Prüfung erfolgreich.

Live-HTTP-Prüfung: öffentliche Seiten und Health/DB erfolgreich; Web-Statistik leitet ohne Anmeldung zum Login; Telegram-Statistik zeigt ohne Anmeldung keine Berichte. Visits ohne Consent werden nicht gespeichert; Cross-Origin-Anfragen werden abgewiesen; ungültige Nutzdaten werden abgewiesen.

Isolierter Chrome mit echten Produktions-Assets: keine Google-Anfrage vor Consent oder nach Ablehnung, Laden nach Analyse-Zustimmung, öffentliche Navigation erfasst, private Navigation ausgeschlossen, Rückkehr ohne privaten Referrer, keine weitere Messung nach Widerruf. Drei erwartete page_view-Ereignisse, keine Browserfehler. Google-Collector-Anfragen und First-Party-Schreibanfragen wurden im Test lokal abgefangen: keine künstlichen Besuche oder Kundenänderungen. GA4-Echtzeitansicht und tatsächliche Verarbeitung im Google-Konto wurden nicht beobachtet.

Private Datenbanksicherung auf dem Server unter `/root/backups/galeriedutemps/crm-analytics-release-20261120`, erfolgreich in isoliertem PostgreSQL wiederhergestellt und gegen Tabellen-Hashes geprüft. Rollback-Image: `rollback/galeriedutemps:before-crm-analytics-20261120`. Nach Veröffentlichung und Probes unverändert: 108 Produkte, 3 Kunden, 4 Bestellungen, 6 Leads, 5 Benutzer, 5 Bestellpositionen, 2 Kanalkonten, 5 Lead-Nachrichten und 134 Migrationseinträge. Keine Geschäftsdatendifferenzen; keine neuen SQL-Migrationen.

## Admin-Benachrichtigungen und verbleibende Grenzen

Vier aktive Admins, davon zwei mit Telegram verknüpft; beide haben Benachrichtigungen und Digest aktiviert. Keine Web-Push-Abonnements. In Coolify und Host-Cron wurde kein täglicher Morgenbericht gefunden; ein externer Scheduler ist nicht ausgeschlossen. Bestehende Aufgaben für Zahlungseffekte, Reservierungen und Versand laufen erfolgreich. Der neue Statistikbericht und die Digest-Kennzahlen sind im Code verfügbar; ein täglicher Versand wurde weder eingerichtet noch ausgelöst. Keine Nachrichten oder E-Mails versendet.

Die abschließende Dokumentation wird nur auf dem Feature-Branch gesichert und löst keine zweite Veröffentlichung auf main aus. Nicht zugehörige lokale Dateien bleiben unangetastet.
