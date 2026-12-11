# Admin-Recovery fertig vorbereitet – 6. November 2026

## Aktualisierung: Mailabnahme und Release-Go

2026-11-06 21:13 UTC · Featurecommit46f05a9 unverändert. Nutzer hat das richtige Brevo-Konto geöffnet: aktiver GalerieDuTemps-Schlüssel stimmt mit laufendem Container überein; VPS187.127.79.228 bereits autorisiert, Absender GalerieDuTemps <yana.yaroshinskaya97@gmail.com> verifiziert. API /v3/account200. Keine Zugangsdaten/IP-/Absenderregeln geändert. Nach konkreter Freigabe genau eine neutrale Testmail an magomed.dadakaev@gmail.com gesendet; Brevo201 und delivered am6.November22:09:19Berlin. Nutzer bestätigt „habe bekommen !“. Kein Resetlink, kein Passwortreset, keine weitere Mail. Frühere401-Ursache nicht abschließend nachgewiesen; aktueller Zugang funktioniert. Danach separates ausdrückliches „ja“ für Veröffentlichung über GitHub/Coolify. Nun regulärer PR/CI/Main-Rollout; Live-Verifikation folgt und wird separat dokumentiert. Folgende Abschnitte beschreiben den historischen Vorbereitungsstand vor dieser Abnahme.

## Auftrag und tatsächlicher Stand

Nutzer möchte Mailzugang und Recovery fertigstellen. Nach erneuter Brevo-Diagnose wurde der Nutzer um Anmeldung im geöffneten Provider-Tab gebeten; Antwort ausdrücklich „okay später“. Deshalb jetzt nur Recovery-Code auf aktuellem Google-main vorbereitet und lokal vollständig geprüft. Kein Push, kein Live-Deployment, keine Provider-Konfiguration geändert, keine Nachricht oder Mail versendet und kein Reset für das bestehende Nutzerkonto ausgelöst. Live bleibt ee2da25421f1907f5dc60befc060750ca65b39a3 mit bestätigter Google-Anmeldung.

Brevo-GET /v3/account liefert401 unauthorized (Fehlerklasse Zugangsdaten). Im Galerie-Container ist ein API-Schlüssel mit API-Präfix vorhanden, ohne Anführungszeichen oder führende/nachgestellte Leerzeichen; kein SMTP-Schlüssel. Kein Secretwert ausgegeben. Im Browser keine angemeldete Brevo-Sitzung; Loginseite für spätere Nutzeranmeldung geöffnet. Ein Schlüssel oder Absender ist noch nicht erfolgreich geprüft. Kein automatischer Anbieterwechsel.

## Umsetzung

Vorhandenen isolierten Release-Worktree wiederverwendet, neuer Branch fix/admin-recovery-20261106 auf ee2da25. Bestehende27 Originaldateien im kanonischen Workspace anhand HEAD/Status/SHA256 unverändert erhalten.

Die Adminseite /passwort-vergessen und ihr Link am Login ergänzen den vorhandenen /passwort-setzen-Flow. Nur vorhandene aktive Admins erhalten einen Token, gleiche Quittierung für unbekannte/inaktive/gedrosselte/fehlgeschlagene Fälle. Bestehende IP-/E-Mail-Limits bleiben. Quittierung bestätigt nur den Eingang der Anfrage, keine Zustellung. Strikter Mailversand wird abgewartet; Providerfehler und Bearer werden nicht geloggt.

Ausstellung speichert SHA256 statt des192-Bit-Bearers; öffentliche TTL1Stunde. Consumer versteht gleichzeitig alte48-Hex-Klartext-Einladungen bis Ablauf und neue gehashte Tokens.64-Hex-Digests sind keine einlösbaren Links. Beide Seiten werden als Einheit übernommen. Einlösung bleibt atomar, einmalig, mit Aktivitäts-/Ablaufprüfung, bcrypt Cost12 und Löschen des Tokens; Rollen, Kundenkonto und aktivierte TOTP bleiben erhalten.

Neu: benutzerSetupTokenVerwerfen(email,token) löscht nur den zum normalisierten Konto und exakt diesem Digest gehörenden Reset-Token samt Ablauf. Bei Fehlern der Link-Erstellung oder des Mailversands wird diese Bereinigung abgewartet. Ein späterer paralleler Token wird nicht gelöscht. Bestehende frühere Links werden durch eine neue Anfrage weiterhin supersediert; kein Wiederherstellen alter Links.

Keine Migration erforderlich. Google-Konfiguration/Bindings, normaler Login und TOTP-Fix, Telegram und Migration120 unverändert. Bestehende JWT-Sitzungen werden durch Passwortreset nicht zusätzlich widerrufen; das bisherige Verhalten bleibt. Für das IP-Limit müssen Proxy-Header vertrauenswürdig überschrieben sein; zusätzlich limitiert der Flow pro E-Mail.

## Verifikation

- Vorhandene neun Recoverytests zunächst gegen main ohne Requestseite rot, nach gezielter Übernahme grün.
- Neuer Versandfehlerfall mit realem PostgreSQL sowie abgewartete Invalidierung zunächst rot (zwei tatsächliche Fehler), nach exaktem Digest-Cleanup grün. Neuerer paralleler Token bleibt einlösbar.
-32 gezielte Auth-/Recoverytests in8 Dateien grün, einschließlich echtem Auth.js-Adminlogin und bestehender Google-Bindungsregression.
- Unabhängiges Review: P2 fehlende Bereinigung bei Fehler der Link-Erstellung und P3 unzutreffendes Zustellversprechen. P2 mit zusätzlichem fehlgeschlagenem Regressionstest nachgewiesen und behoben; P3 als erforderliche Wahrheitskorrektur gemäß Design umgesetzt. Danach sechs Action-/URLtests grün.
- Abschließender frischer Gesamtstand nach allen Korrekturen: **1014/1014 Tests in144 Dateien ohne Skips**, TypeScript, Produktionsbuild und Diffprüfung erfolgreich. Bereichslint ohne neue Warnungen; zwei bestehende Hook-Warnungen im unverändert gebliebenen Effektcode der Loginseite exakt gegen HEAD verglichen.
- Isolierter echter Produktionsserver: /login, /passwort-vergessen, /login/social und /passwort-setzen200, dynamisch/no-store, passende Script-CSP-Nonces und pro Anfrage neue Nonce. Forgot-Link und Requestformular gerendert. Providerliste weiterhin credentials/google/social-complete. Keine echten Mailprovider-Zugangsdaten im Testserver, keine Mails oder tatsächlichen Nutzerresets.
- Tests ausschließlich TEST_DATABASE_URL mit kurzlebigem PostgreSQL; keine produktive DATABASE_URL. Mailadapter in Integrationsfällen ersetzt. Keine zusätzliche Datenbank-/Backup-/Projektkopie.

## Offen – vor produktiver Freigabe

1. Nutzer meldet sich später beim bestehenden Brevo-Konto an. Dort den abgewiesenen API-Zugang klären; keine Schlüssel im Chat. Erforderliche Credentials nur über privaten Dateipfad oder Galerie-Coolify hinterlegen. Neue Sicherheitszugänge nur konkret freigegeben erzeugen; vorhandene Keys nicht blind löschen/rotieren.
2. Account-/Absender-/Domainfreigabe und, falls angezeigt, API-IP-Regeln lesen; bestehende Sicherheitsregeln nicht pauschal abschalten. Änderungen auf Galerie begrenzen.
3. Einen neutralen Testmail-Versand an das eigene Konto ausdrücklich freigeben und Providerannahme sowie Zustellung prüfen. Dafür keinen Resetlink ausstellen und kein Passwort ändern.
4. Erst nach gültigem Mailzugang, Versandabnahme und gesondertem Live-Go diesen isolierten Recovery-Release regulär über GitHub/CI/Coolify veröffentlichen. Hashissuer und Consumer gemeinsam; kein Telegram-Code und keine SQL-Migration mitnehmen. Persönlichen Reset nicht als Abnahmetest erzwingen.

Prüfartefakte: /root/.hermes/cache/scratch/gdt-recovery-20261106 (Maildiagnose, ursprüngliches Manifest, Red/Green, unabhängiges Review, abschließende Ergebnisse, Renderprüfung). Frühere Test-/Buildprotokolle vor dem Reviewfix sind separat unter pre-review-* archiviert und keine Abschlussnachweise.
