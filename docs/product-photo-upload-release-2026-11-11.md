# Mehrfachupload — live am 11. November 2026

Nach der geprüften Übergabe zu PR32 gab der Nutzer mit „Weiter“ die Veröffentlichung frei. PR32 regulär gemergt09:29:40UTC; Live `72cae4ff08ed3b31810478a3574618ae31cc1853` hat exakt den geprüften Dateibaum von `7a64698225741d4dc2bd7a76513f49cc5085b4df`.

## Fehler und vorherige Prüfung

Die Galerie besitzt keine Zwei-Bilder-Grenze. Im isolierten Live-Image ließen sich fünf PNGs über1MiB sowie ein späteres sechstes Foto speichern und in der Mini-App anzeigen. Der erste Service-Worker-Claim lud jedoch die normale Webverwaltung mitten in einer weiteren Uploadqueue neu. Ohne Worker wurden acht Bilder gespeichert; mit Worker folgten auf Uploadstart ein Controllerwechsel und eine echte Seitennavigation.

Die erste Workerübernahme lädt aktuelle Seiten nun nicht mehr. Auch spätere Workerupdates unterbrechen Produktseiten unter `/app/produkte` und `/admin/produkte` nicht. Öffentliche Seiten behalten den einmaligen Reload bei tatsächlichem Workerupdate. Controller-/Loadlistener werden beim Unmount entfernt. Keine Änderung an Dateigrößen, Storage, Datenbank oder Kanalzugriffen.

Sieben neue Ereignis-/Lifecycle-Regressionen zuerst6rot/1grün, anschließend47/47 gezielte Prüfungen mit vorhandenen Upload-/Editortests grün; TypeScript, Bereichslint und Diffprüfung erfolgreich. Unabhängiges Source-Review ohne wichtige/kritische Befunde. PR- und Main-CI jeweils1245/1245 Tests in176 Dateien, ohne Skips sowohl regulär als auch im Coverage-Lauf, Build und Migrations-/Schema-Prüfung grün.

Produktionsbuild der korrigierten Fassung in isoliertem Chrome-/PostgreSQL-Ablauf geprüft: fünf Fotos gemeinsam, sechstes später über Telegram, zwei weitere über die Webverwaltung. Alle acht Dateien jeweilsüber1MiB, Reload erhält Galerie, alle acht Mini-App-Bilder dekodiert. Worker dabei aktiv, keine automatische Dokumentnavigation während Upload, kein Seitenfehler oder horizontaler Überlauf. DB-Abgleich: acht unterschiedliche Bild-URLs und genau ein Hauptbild. SDK/Auth-Bootstrap und externe Botantworten simuliert; Serveraktionen, Auth-/DB-Prüfungen, Sharp, Speicherung und Rendering real. Native Telegram-Geräteabnahme wird nicht behauptet. Isolierte Testressourcen und private Sitzungen vor Veröffentlichung entfernt.

## Rollout und Liveprüfung

- Coolify4079 scheiterte an dem bereits beobachteten Turbopack-/Google-Fontfehler `next/font/google queries have exactly one entry`; der bisherige gesunde Container blieb verfügbar. Derselbe Commit wurde ohne Code-/Konfigurationsänderung erneut regulär über Coolify gebaut.
- Coolify4080/`zheeym5xyg6r2ffqirkqcuco` erfolgreich09:37:34UTC; Container `214bd8e31b8a` mit genau72cae4f healthy. Kein zusätzlicher Anwendungspatch für den Fontfehler nötig.
- Vorher-/Nachher-Vergleich sämtlicher Migrationsledger-Einträge identisch; Datei-/Ledger-SHA120–126, RLS und25MB-Actiongrenze bestätigt. Auth-/DB-/Storage-/Cronkonfiguration und persistente Mounts unverändert. Keine neue Migration und keine produktive Testbestellung, Produkt-, Bild- oder Kanaländerung.
- Login-/Kundenlogin-/Recoveryseiten und Health HTTP200, Styles geladen. Google-/Telegram-OAuthstarts mit korrekten Callbacks, PKCE, State und Nonce bestätigt; keine externe persönliche Anmeldung durchgeführt.
- Frischer Live-Chrome mit echtem Worker: erste Workerübernahme erzeugt keinen erneuten Dokumentrequest. Synthetische `controllerchange`-Ereignisse bei clientseitig gesetzten Produktpfaden erhalten die Eingabe; Rückkehr zur öffentlichen Loginseite und synthetisches Update führen weiterhin genau einen Dokumentreload aus. Kein authentifizierter Produktzugriff oder Produktwrite dafür erforderlich. Ein erster Test zählte auch Nexts gleichartige History-Änderungen als Navigation; die korrekte Prüfung zählt vollständige Dokumentrequests und bestand ohne Anwendungscodeänderung.
- Versandauftrag24 weiterhin aktiv alle zwei Minuten, nach Rollout regulärer Lauf09:38:05–09:38:06UTC erfolgreich, sämtliche Zähler0. Keine echten Kundenmeldungen ausgelöst.

Nachweise unter `docs/verification/multiphoto-20261111/`; weitere lokale Browser-/Shellprotokolle in `output/multiphoto-20261110/` und `output/multiphoto-release-20261111/` außerhalb des Repos.

## Rückweg und Abschluss

Vorheriges Image e91a5f1 als `rollback/galeriedutemps:multiphoto-before-20261111` erhalten. Bei Rückfall ausschließlich das Anwendungsimage zurücksetzen; Datenbankschema unverändert. Frühere geprüfte Datenbanksicherungen bleiben erhalten. Temporärer privater Konfigurationsvergleich wird nach erfolgreichem Abgleich entfernt, nicht geheime Migrationsnachweise bleiben im privaten Releaseordner `/root/backups/galeriedutemps/multiphoto-20261111/`.

Abschlussdokumentation wird nur auf dem bisherigen Featurebranch gesichert, ohne zweiten Main-Push/Rollout.
