# VIP-Vorauswahl: Betrieb und Rollout

Stand: 2026-09-22. Implementierung mit `8d7395d` nach `main` übernommen; der
Produktions-Rollout wurde ausdrücklich freigegeben. Der private Bucket und Migration
113 sind eingerichtet und geprüft. App-Deployment und echter Telegram-Rollen-Smoke
bleiben bis zu ihrem jeweiligen Nachweis offen.

## Vorbedingungen und Freigabe

- Review des vollständigen Branch-Diffs und ausdrückliches Go für `main`/Coolify,
  Produktionsmigration und Storage-Konfiguration einholen. Ein Push nach `main`
  löst das Deployment aus.
- Aktuell laufenden Produktions-Commit/Image-Digest, DB-Migrationsstand und Backup
  protokollieren. Historische Hashes aus PROJECT_STATE nicht ungeprüft als aktuellen
  Rollback-Punkt verwenden. Restore-Möglichkeit prüfen.
- Einen isolierten Staging-Stack mit separater DB und Storage verwenden. Keine
  Produktions-Cookies, Service-Schlüssel oder echten Kunden in Testfixtures kopieren.
- Bestehende Telegram-Anmeldung muss funktionieren. Benötigt werden ein aktiver,
  Telegram-verknüpfter `admin`/`superadmin`, ein verknüpfter VIP-Testkunde, ein normaler
  Kunde und ein Gast. Der CRM-Status „VIP“ allein gewährt keinen Zugriff.

## Server-Konfiguration und privater Speicher

| Variable | Vertrag |
| --- | --- |
| `SUPABASE_URL` | HTTPS-Projekt-URL des freigegebenen Storage-Projekts, ohne Zugangsdaten, Query oder Fragment |
| `SUPABASE_SERVICE_ROLE_KEY` | Serverseitiges Storage-Secret; niemals `NEXT_PUBLIC_*`, HTML, Logs oder Client-Konfiguration |
| `SUPABASE_VIP_BUCKET` | Exakt `vip-previews`; kein Default auf den öffentlichen Produkt-Bucket |
| `DATABASE_URL` | Freigegebene App-Datenbank mit den geprüften Migrationen einschließlich 113 |
| `AUTH_SECRET` oder `NEXTAUTH_SECRET` | Stabiler geheimer Schlüssel für Telegram-Sitzungen; nicht pro Containerstart wechseln |
| `NEXTAUTH_URL`, `NEXT_PUBLIC_SITE_URL` | Tatsächliche HTTPS-App-URL für den jeweiligen Stack |

Der Betreiber legt nach Freigabe den separaten Bucket **`vip-previews` mit
`public=false`** an. Keine anonymen oder allgemeinen `authenticated`-Lesepolicies
für dessen Objekte hinzufügen; bestehende globale Storage-Policies ausdrücklich
auf unerwünschten Zugriff auf diesen Bucket prüfen. Der Service-Zugang bleibt auf
dem Server. Es werden keine öffentlichen URLs oder Signed URLs an Kunden gegeben.

Uploads prüfen die Bucket-Metadaten auf `public=false`, akzeptieren JPEG/PNG/WebP
bis 20 MiB und höchstens zehn Bilder pro Karte. Sharp erzeugt WebP bis 1600×1600
ohne EXIF. Das Objekt liegt unter `vip/<preview-uuid>/<image-uuid>.webp`.
Kein öffentlicher Filesystem-Fallback: die bestehenden Produkt-Upload-Volumes oder
öffentlichen Produkt-Buckets erfüllen diesen Vertrag nicht.

Kunden laden ausschließlich `/api/telegram/vip/images/<image-uuid>` mit ihrer
Telegram-Sitzung. GET und HEAD prüfen aktuelle Rolle, Bindung, VIP-Mitgliedschaft,
Kartenstatus und gegebenenfalls Sourcing-Status erneut. Antworten verwenden
`Cache-Control: private, no-store`; Reverse Proxy, CDN, Service Worker und
Bildoptimierer dürfen diese Route nicht öffentlich cachen. Aktive Admins können
auch Entwürfe und zurückgezogene Bilder prüfen.

Die Privatheit des Buckets muss dauerhaft überwacht werden: die Anwendung prüft
sie beim Upload, nicht bei jedem Lesezugriff. Ein später öffentlich geschalteter
Bucket wäre unabhängig von der App-Autorisierung ein Sicherheitsvorfall.

## Migration 113 und Deployment-Reihenfolge

1. Auf Staging vollständige Verifikation durchführen. `npm run test:db` startet
   automatisch eine wegwerfbare PostgreSQL-16-Instanz und entfernt sie danach.
   `TEST_DATABASE_URL` niemals auf eine produktive oder normale Entwicklungs-DB
   setzen: die Testfixtures setzen das komplette Schema `sebo` zurück.
2. `sql/113_vip_previews.sql` und den gesamten ausstehenden Migrationssatz gegen
   das aktuelle `sebo.schema_migrations` vergleichen. 113 ergänzt
   `vip_previews`, `vip_preview_images`, `vip_memberships`, `vip_interests`,
   Constraints, Indizes, Aktualisierungstrigger und Service-only-RLS. Sie hängt von
   den vorhandenen Kunden-, Benutzer- und Sourcing-Tabellen ab. Die automatisch
   ausgeführten Migrationen können auch ältere noch ausstehende Dateien umfassen;
   bei unerwarteten Migrationen oder Hash-Abweichungen anhalten, kein `--force`.
3. Nach Produktionsfreigabe privaten Bucket und Server-ENV einrichten. Dann den
   freigegebenen Migrationslauf über den bestehenden Deploymentprozess oder
   `npm run db:migrate` genau einmal ausführen. Der Runner schreibt die Migration
   und ihren Ledger-Eintrag transaktional. **Auch `db:migrate:dry` führt das
   Bootstrap-SQL aus und ist daher kein garantiert schreibfreier Produktionscheck.**
4. Ledger-Eintrag und SHA-256 für `113_vip_previews.sql`, alle vier Tabellen,
   aktivierte RLS/Service-only-Policies, Foreign Keys, Preis-Paar-Constraint und
   den eindeutigen Interessenindex prüfen. Migration 113 legt keinen Bucket an
   und erteilt keinen Kunden automatisch VIP.
5. Freigegebenen App-Commit deployen; Image/Commit und Healthcheck protokollieren.
   Erst nach den folgenden Berechtigungsprüfungen reale VIP-Kunden freischalten.

Lokale/CI-Prüfung (aus dem Branch-Root, Testumgebung ohne Produktionssecrets):

```bash
npm run test:db
NODE_ENV=test npm test
npx tsc --noEmit
npm run lint
npm run build
git diff --check
```

`npm test` ohne `TEST_DATABASE_URL` überspringt DB-Suites; das ersetzt den ersten
Schritt nicht. Falls die Shell `NODE_ENV=production` erbt, benötigt Vitest explizit
`NODE_ENV=test` für React-`act`. Build mit seinem vorgesehenen Produktionsmodus
ausführen. Vorhandene Warnungen separat protokollieren.

## Verbindlicher Storage- und Telegram-Smoke

Für jeden Schritt Zeitpunkt, Stack, Commit, Rolle und Ergebnis ohne Secrets
festhalten. Die automatisierten Tests ersetzen diesen echten Geräte-/Bucket-Test
nicht. Derzeit sind sämtliche Punkte dieses Abschnitts für den Rollout offen.

1. Im echten mobilen Telegram-Client mit dem Testadmin `/tg/admin/vip` öffnen.
   HTTPS-Link als Entwurf speichern; ohne Text, Bild oder Rechtebestätigung darf
   Freigabe nicht gelingen. Eigenes/freigegebenes Bild hochladen, Reihenfolge und
   Darstellung prüfen, Rechte bestätigen und ausdrücklich veröffentlichen.
   Währenddessen dürfen keine Requests an den Quell-Marktplatz auftreten.
2. Als freigeschalteter VIP `/tg/vip` öffnen: Bild, Text, optionaler Richtpreis und
   Unverbindlichkeitshinweis sichtbar. Auch ohne Richtpreis Interesse markieren,
   doppelt klicken, zurücknehmen und wieder markieren. Admin sieht genau einen
   zugehörigen historischen Interessen-Datensatz; keine Bestellung/Reservierung.
   JSON/RSC/HTML und Browsernetzwerk auf Quell-Link, Plattform, Einkaufspreis,
   interne Notizen und Storage-Schlüssel prüfen.
3. GET/HEAD derselben Bild-URL als Gast ohne Cookie und als normaler Kunde:
   403, keine Bildbytes. Direkte Storage-URL
   `/storage/v1/object/public/vip-previews/<key>` sowie unberechtigtes Lesen über
   die Storage-API müssen scheitern, auch mit den im Client verfügbaren anon- bzw.
   gewöhnlichen Auth-Zugangsdaten. HTTP-Status allein reicht nicht: Body auf
   tatsächliche Nichtauslieferung der Testbildbytes prüfen.
4. VIP widerrufen, ursprüngliches Cookie behalten, erneut Feed, Interesse sowie
   Bild-GET/HEAD aufrufen: kein Feedinhalt, abgewiesene Mutation, Bild 403 mit
   leerem Body und private/no-store. Kunde ohne Telegram-Bindung oder mit fremder
   aktueller Bindung darf ebenfalls nicht zugreifen. Adminrechte nicht eigens
   für Kunden vergeben.
5. VIP erneut freischalten, Karte zurückziehen: sofort aus dem neu geladenen Feed
   entfernt, neue Interessen und Rücknahmen verweigert, Bild 404 ohne Bytes;
   Historie bleibt erhalten. Bereits heruntergeladene Bilder/Screenshots können
   technisch nicht zurückgerufen werden. Kundentext oder Bildänderung setzt eine
   sichtbare Karte auf Entwurf und verlangt erneute Prüfung/Freigabe.
6. Auf Staging DB-Ausfall und fehlende/falsche Storage-Konfiguration testen:
   kein Feed/Bild bei DB-Ausfall, keine erfolgreiche Interessenmutation, keine
   internen Fehlerdetails im Client. Fehlgeschlagener Upload erzeugt keine
   veröffentlichbare neue Bildzeile. Nach Wiederherstellung erneut erfolgreich
   lesen; anschließend App-Container neu starten und das private Testbild wieder
   laden, um externe Persistenz zu belegen.
7. Telegram Light/Dark und schmale mobile Ansichten prüfen: Navigation, Editor,
   Rechte-Checkbox, Fehlermeldungen, Bilder, Interesse und Widerruf. Bekannte
   geringfügige Restpunkte: ein gastzuerst geladener VIP-Tab kann auf gleichem Pfad
   bis zu erneuter Navigation fehlen; URL-Titelvorschläge können Prozentkodierung
   enthalten. Beide umgehen keine Serverberechtigung.

## Rückzug und Wiederherstellung

Bei einzelnen Karten im Admin-Editor „Zurückziehen“ verwenden. Bei einem Kunden
die VIP-Freigabe widerrufen. Beide Änderungen wirken auf nachfolgende Serverabrufe
und erhalten die Interessenhistorie. Bei einem gesamten VIP-Vorfall zunächst
Mitgliedschaften widerrufen bzw. Karten zurückziehen; ist die App nicht bedienbar,
den freigegebenen Ingress-Zugang zu `/tg/vip` und `/api/telegram/vip/images` sperren
und einen geprüften vorherigen App-Stand deployen. Nur das Entfernen der
Storage-ENV sperrt Bildbytes, aber nicht Karten und Interessen.

Die additive Migration 113 bei einem App-Rollback bestehen lassen. Keine Tabellen,
Interessen, Membership-Historie oder Bucket-Objekte als schnellen Rollback löschen;
eine spätere Datenbereinigung benötigt ein eigenes Backup-/Freigabeverfahren.
Bucket immer privat halten. Bei versehentlicher Veröffentlichung sofort private
Konfiguration/Policies wiederherstellen, mögliche externe Caches berücksichtigen
und den Vorfall separat untersuchen. Bei Secret-Kompromittierung Zugangsdaten
rotieren und betroffene serverseitige ENV aktualisieren.

Bei unklarem DB-COMMIT nach Upload kann ein privates verwaistes Objekt verbleiben.
Vor einer Bereinigung unter demselben Preview-Lock sicher feststellen, dass kein
DB-Verweis mehr existiert; ein fehlgeschlagener Request allein beweist keinen
Rollback. Nach jeder Wiederherstellung die Rollenmatrix und Persistenz erneut
prüfen, bevor VIP erneut freigegeben wird.
