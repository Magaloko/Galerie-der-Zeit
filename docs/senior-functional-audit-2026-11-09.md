# Funktions- und Sicherheitsprüfung — 9. November 2026

## Ergebnis

**Keine pauschale Freigabe „alle Funktionen funktionieren“.** Die breite Prüfung hat 16 konkrete Befunde ergeben, davon vier mit hoher Priorität (P1). Es wurde kein Anwendungscode geändert und kein neues Deployment ausgelöst. Die produktive Anwendung bleibt auf `339364796a272ac61672fd60f10d6f67859b854e`.

P1 bedeutet: vor weiterer Nutzung des betroffenen Zahlungs-/Bonuspunktepfads beziehungsweise als zeitnahe Sicherheitskorrektur bearbeiten. P2 bedeutet: reproduzierbarer Funktions-, Datenschutz- oder Zustandsfehler mit begrenzterem Umfang. Ein erfolgreicher Seitenaufruf ist kein Nachweis sämtlicher Aktionen dieser Seite.

## Befunde mit hoher Priorität

### F01 · P1 · Punkte-Einlösung scheitert an SQL

`src/lib/db/loyalty.ts:220`: `VALUES ($1, $2, -$3, 'redeem', $4)` lässt den Typ des negierten Parameters offen. PostgreSQL meldet `42725: operator is not unique: - unknown`.

**Nachweis:** Die echte Funktion gegen die wiederhergestellte isolierte Datenbank scheitert bei ausreichendem Guthaben. Unabhängiges `EXPLAIN INSERT` in einer Read-only-Transaktion bestätigt den Fehler; mit explizitem Integer-Cast lässt sich die Abfrage planen. Die gesamte Einlösung wird zurückgerollt. Der Zahlungsnachlauf kann dadurch vor weiteren Gutschriften/Benachrichtigungen abbrechen, obwohl der rabattierte Betrag bereits zur Zahlung verwendet wurde. Keine echte Zahlung ausgeführt.

**Korrektur:** Parameter explizit typisieren; Einlösung und wiederholbaren Zahlungsnachlauf mit echter PostgreSQL-Transaktion prüfen.

### F02 · P1 · Dasselbe Guthaben rabattiert mehrere offene Bestellungen

`src/app/(public)/checkout/loyalty-actions.ts:57`, `src/lib/db/loyalty.ts:185`: Die Rabattvergabe reserviert oder verbraucht keine Punkte. Bei 100 verfügbaren Punkten akzeptiert die echte Checkout-Action zweimal 100 Punkte für zwei unterschiedliche offene Bestellungen; beide erhalten 10.000 Cent Rabatt, der Kontostand bleibt 100.

**Nachweis:** Echte Checkout-Action mit isolierter Datenbank, kontrollierter synthetischer Eigentümerprüfung und ohne externe Provider. Die späteren Einlösungen scheitern aktuell bereits an F01. Es wird ausdrücklich keine erfolgreiche erste Abbuchung behauptet.

**Korrektur:** Guthaben transaktional reservieren, Freigabe bei Abbruch und Verbrauch bei Zahlung verbindlich koppeln. Nur F01 zu korrigieren beseitigt diesen strukturellen Fehler nicht.

### F03 · P1 · Kaspi umgeht die Shop-Notabschaltung

`src/app/api/checkout/kaspi/route.ts:22`, `src/lib/payment/kaspi.ts:37`: Der Kaspi-Pfad prüft die globale Kaufbereitschaft nicht. Ein berechtigter Besitzer einer offenen Bestellung kann trotz `EMERGENCY_SHOP_DISABLE=true` eine Provider-Zahlung anstoßen.

**Nachweis:** Tatsächlicher POST-Handler mit kontrolliertem DB-/Provider-Mock: HTTP 200, ein Provider-Create, null Aufrufe des Shop-Guards. Kein echter Kaspi-Aufruf. Source-Review bestätigt die fehlende Sperre.

**Korrektur:** Den zentralen serverseitigen Shop-Guard vor Zahlungszustandsänderung und Provider-Aufruf anwenden; alle Zahlungsarten mit derselben Sperrinvariante prüfen.

### F04 · P1 · Login-API fällt aus dem vorgesehenen Rate-Limit

`src/proxy.ts:73` enthält zwar ein Limit für `/api/auth`, der Matcher ab Zeile 254 erfasst diese Route jedoch nicht. `src/app/api/auth/[...nextauth]/route.ts` exportiert die Handler direkt.

**Nachweis:** Zwölf falsche Credentials-Anmeldungen über den tatsächlichen Auth.js-Endpunkt, gleicher Client/Session, alle regulär verarbeitet, keine HTTP-429-Antwort trotz konfiguriertem Limit 10/60 Sekunden. Ausschließlich synthetisches Konto in der isolierten Umgebung. Eine zusätzliche externe WAF-Sperre wurde nicht nachgewiesen; keine Brute-Force-Prüfung gegen Produktion.

**Korrektur:** API tatsächlich in den Schutz aufnehmen beziehungsweise im Handler begrenzen; vorhandene Proxy-/Mehrinstanz-Grenzen berücksichtigen.

## Weitere Befunde

| ID | Priorität | Fehler und Nachweis | Ausgangspunkt |
| --- | --- | --- | --- |
| F05 | P2 | Kaufgutschriften erhöhen nur Lifetime-/Leveldaten, nicht das nutzbare Guthaben. Echte Gutschrift 10: verfügbar 20→20, Lifetime 20→30. | `src/lib/db/loyalty.ts:146`, `sql/072_loyalty_system.sql:103` |
| F06 | P2 | Zweite manuelle Gutschrift desselben Kunden scheitert an `UNIQUE NULLS NOT DISTINCT(customer_id,order_id,reason)` bei `order_id=NULL`. Echter Admin-Endpunkt: zuerst 200, danach 500; zweite Transaktion zurückgerollt. Entsprechendes Problem bei wiederholtem manuellem Abzug. | `sql/072_loyalty_system.sql:47`, `src/lib/db/loyalty.ts:238` |
| F07 | P2 | Generischer Admin-Statuswechsel auf „paid“ setzt Bestellstatus, lässt aber `payment_status='unpaid'`. Im echten Browserformular gespeichert und anschließend in der Test-DB bestätigt. | `src/app/(admin)/admin/bestellungen/actions.ts:66`, `src/lib/db/orders.ts:964` |
| F08 | P2 | Frühes Fulfillment kann eine noch unbezahlte Bestellung auf `fulfilled` setzen. Ein späterer Stripe-Zahlungseingang läuft in den „advanced“-Pfad, ohne diesen gewöhnlichen Fulfillment-Fall als bezahlt abzugleichen. **Source-Nachweis**, kein echter Stripe-/Versandvorgang; unbezahlter Versand kann bei Nachnahme fachlich erlaubt sein, der spätere Zahlungsabgleich muss trotzdem stimmen. | `src/lib/db/fulfillment.ts:168`, `src/lib/db/orders.ts:1048`, `src/app/api/stripe/webhook/route.ts:135` |
| F09 | P2 | Bei manuell beanspruchten Zahlungsarten können Reservierungen festhängen: Cancel-Guard lehnt ab, regulärer Ablauf überspringt manuelle Methoden, `reserve_bis` allein wird nicht wirksam abgearbeitet. **Source-Nachweis im Repository**; zusätzliche externe Jobs/DB-Trigger wurden nicht vollständig auditiert. | `src/lib/db/orders.ts:1146`, `src/lib/db/orders.ts:1352`, `src/app/api/checkout/vor-ort/route.ts:64` |
| F10 | P2 | Kundenprofil serialisiert den vollständigen Kundendatensatz an Client-Komponenten. Die HTTP-Antwort enthält nachweislich den eigenen vollständigen synthetischen bcrypt-Passworthash. Kein fremdes Konto ausgelesen. | `src/lib/db/customers.ts:72`, `src/app/kunde/profil/page.tsx:52` |
| F11 | P2 | Deaktivierter Administrator behält Zugriff über seine bestehende JWT-Sitzung. Testkonto deaktiviert: bestehende Sitzung geschützte API 200/superadmin, neue Anmeldung abgelehnt. JWT-Laufzeit acht Stunden; aktive Rolle wird im generischen Admin-Guard nicht frisch geprüft. | `src/lib/auth/config.ts:201`, `src/lib/auth/config.ts:217`, `src/lib/auth/config.ts:252` |
| F12 | P2 | Kunde gerät beim Aufruf von `/admin` oder `/app` in eine Weiterleitungsschleife `/affiliate`↔`/admin`. Vier-Rollen-HTTP-Probe bestätigt. Kein nachgewiesener Zugriffsgewinn. | `src/proxy.ts:123`, `src/proxy.ts:141` |
| F13 | P2 | Entwicklungsroute `/api/test-loyalty` ist anonym erreichbar und gibt interne Loyalty-Einstellungen sowie Bestands-/Kundenzähler aus. Isoliert und **live read-only HTTP 200** bestätigt; Ausgabe im Prüfprotokoll auf Schlüsselnamen beschränkt. | `src/app/api/test-loyalty/route.ts:10` |
| F14 | P2 | Commerce-Operations-Seite liefert mit vorhandenen Aktionszeilen HTTP 500. `formAction` erzeugt gewöhnliche Funktionen für Server-Formulare, ohne gültige Server-Action-Deklaration. Browser, HTTP und isoliertes Serverlog bestätigen „Functions cannot be passed directly to Client Components“. | `src/app/(admin)/admin/commerce/operations/operation-quick-actions.tsx:137` |
| F15 | P2 | Affiliate-Klickstatistik hat ungültiges `COUNT(*)::int FILTER` (42601); Timeline zusätzlich rekursiven date/timestamp-Konflikt (42804). Echte Queries gegen PostgreSQL bestätigt. Dashboard fängt Fehler ab und erscheint mit fehlenden Statistiken trotzdem als HTTP 200. | `src/lib/db/affiliate-tracking.ts:103`, `src/lib/db/affiliate-tracking.ts:126`, `src/app/affiliate/page.tsx` |
| F16 | P2 | Bildpipeline entfernt EXIF/GPS entgegen Kommentar nicht zuverlässig: `.withMetadata({exif:{}})` erhält vorhandene EXIF-Daten. Kontrolliertes Bild durch installierte Sharp-Pipeline: 358 EXIF-Bytes einschließlich synthetischer GPS-/Artist-Werte bleiben erhalten. Keine realen Standortdaten veröffentlicht. | `src/lib/storage/upload.ts:191`, `src/lib/storage/upload.ts:217`, `src/lib/storage/upload.ts:229` |

## Umfang und erfolgreiche Kontrollen

- Projektidentität `Magaloko/GalerieDuTemps` / `galeriedutemps` bestätigt. Geprüfter Anwendungscode entspricht dem produktiven Image `3393647`; Branch-HEAD `f42cc7a` enthält lediglich spätere Release-Dokumentation.
- 312 Route-Handler/Seiten inventarisiert: 233 Seiten und 79 sonstige Handler. 221 Seiten mit passenden Rollen/Testdaten aufgerufen: 219×200, eine erwartete Eigentumsschutz-404, ein tatsächlicher 500-Fehler (F14), keine Transportfehler. Bei 12 dynamischen Detailseiten fehlen passende Entitäten; diese wurden nicht als bestanden gezählt.
- Ergänzende RSC-Prüfung der erfolgreichen Admin-/Operator-Seiten fand keine weiteren gestreamten Fehler-Digests.
- 28 gezielte Chrome-Browserfälle über Admin, Kunde, Affiliate und öffentliche Seiten; ausgewählte mobile Ansichten bei 390 px ohne horizontalen Überlauf oder zusätzliche JavaScript-Seitenfehler. Formulare für Kundenprofil und Passwort tatsächlich gespeichert; Admin-Statuswechsel deckte F07 auf.
- Produkt-CRUD tatsächlich durchlaufen: Admin erstellt/ändert/löscht, direktes Setzen „verkauft“ wird abgelehnt, gelöschtes Produkt 404. Anonyme/Kunden-Schreibversuche 403, private Produktabfrage geschützt.
- Vier Rollen über echte Credentials-/CSRF-/Session-Flows geprüft. Anonyme Admin-API 401, Kunden/Admin-Flächen getrennt, eigene Kundenbestellung 200, fremde Bestellung 404. Dies widerlegt nicht die gesonderten F04/F10/F11/F12.
- Die unmittelbar vorherige CI desselben Anwendungscodes bestand mit **1046 Tests in 148 Dateien ohne Skips**, inklusive DB-Tests, Build und separatem Coverage-Lauf. Diese Tests wurden nicht als neue vollständige Funktionsabnahme ausgegeben. Die Coverage-Konfiguration erfasst nur vier ausdrücklich ausgewählte Hilfsmodule, nicht die gesamte Anwendung.
- Live read-only: Health 200, Admin-Loyalty-API anonym 401, F13 bestätigt. Der vorherige Release-Smoke zeigte Google-/Telegram-Buttons auf beiden Logins, Providerregistrierung und OAuth-Start mit Callback/State/Nonce/PKCE.

## Grenzen der Abnahme

Die erfolgreiche persönliche Telegram-OIDC-Anmeldung bis zum richtigen Konto bleibt offen. Das Eingeloggtsein in der Telegram-App ist kein Website-Login-Nachweis. Telegram-Mini-App-Seiten wurden mit ausschließlich in der Testkopie erzeugten Cookies geprüft; native Telegram-SDK-/Geräteinteraktion und reale Bot-Webhooks sind damit nicht abgenommen.

Keine echten Zahlungen, Rückzahlungen, Auszahlungen, Versandaufträge, Nachrichten, Resetmails oder Kundendatenänderungen ausgelöst. Externe Stripe-/Kaspi-/Mail-/Storage-/Telegram-Roundtrips sind dadurch nicht vollständig end-to-end bestätigt. Die 12 nicht ausgeübten Seiten betreffen fehlende Detailentitäten unter Auszahlungen, Bestellentwürfen, Brands, Commerce-Cases, Landingpages und Kanalimporten. Auch ein erfolgreicher SSR-/Browser-Render beweist keine vollständig geprüfte CRUD-Matrix aller 79 Handler und aller Formulare.

## Isolation, Artefakte und Abschluss

Der echte produktive Docker-Build lief gegen eine privat wiederhergestellte, anschließend mit synthetischen Konten ergänzte PostgreSQL-Testkopie. Eigenes Docker-Netzwerk `--internal`, keine veröffentlichten Ports, keine produktiven Zahlungs-/Mail-/Telegram-Providerzugänge. Zugriff nur über zwei lokale SSH-Tunnel. Produktionsschlüssel zur Entschlüsselung der privaten Kopie wurden ausschließlich intern auf dem Server verwendet und nicht ausgegeben.

Rohdaten mit Passwörtern, Sitzungscookies und privaten Restore-/Serverdateien wurden entfernt; Testcontainer, Netzwerk und Tunnel ebenfalls entfernt. Das ursprüngliche private Release-Backup bleibt erhalten. Abschlussprüfung: produktives Image weiterhin `3393647`, Container healthy; null synthetische Auditkonten in produktiven Benutzer-/Kunden-/Affiliate-Tabellen.

Sanitisierte Nachweise und wiederholbare Prüfskripte liegen außerhalb des Repositories unter `output/senior-audit-20261109/`, insbesondere `page-crawl-summary.json`, `auth-and-role-results.json`, `product-crud-results.json`, `loyalty-api-results.json`, `browser-workflow-results.json`, `db-business-results.json`, `backend-probes-result.json`, `redemption-sql-parse-results.json` und `session-revocation-result.json`. Private Fixture-Dateien sind absichtlich nicht Bestandteil der Übergabe; die Skripte benötigen für Wiederholung eine neu isolierte Testumgebung.

Empfohlene Bearbeitung: zuerst F01–F04 mit echten DB-/Handler-Regressionsfällen, danach F07–F11 und F16, anschließend übrige Funktionsfehler. Zahlungs-/Guthabenstatus nach jeder Korrektur als zusammenhängende Zustandsmaschine prüfen. Dieser Audit allein behebt keinen Befund und ist keine zusätzliche Live-Freigabe.
