# Google-Anmeldung – isolierter Release am 6. November 2026

## Freigabe und Umfang

Explizite Nutzerfreigabe „aktiviere die google anmeldung“. Basis ist die erneut bestätigte Live-/main-Revision eba121354b37dc8645b035ecd47f31bfe2046807. Bestehenden sauberen Release-Worktree /root/.hermes/cache/scratch/galerie-login-release auf neuem Featurebranch feat/google-login-20261106 wiederverwendet; ursprüngliche 27 lokale Änderungen anhand Status/HEAD/SHA256 unverändert erhalten.

Google-OIDC verwendet direkt Auth.js, PKCE/State/Nonce, issuer accounts.google.com und ausschließlich openid/email/profile. Supabase bleibt Datenbank-/Storage-Anbieter, keine Migration bestehender Sitzungen zu Supabase Auth. Neuer vom Nutzer selbst erstellter Webclient ...dva2crodookji6oidl4obhkje4cn9b9o.apps.googleusercontent.com mit einzigem Callback https://galerie.apps.dadakaev.tech/api/auth/callback/google. JSON außerhalb des Repositorys lokal geprüft; Schlüssel nie ausgegeben. Zwei Galerie-spezifische Coolify-Runtimevariablen über dessen verschlüsseltes EnvironmentVariable-Modell verborgen gespeichert; keine Build-Secrets, alle anderen Umgebungsvariablen unverändert.

Erster Google-Login erfordert ein vorhandenes Galerie-Konto und dessen Passwort sowie aktivierte Admin-2FA. Verifizierte E-Mail allein vergibt keine Rechte und bindet kein Konto. Spätere Anmeldung nutzt stabile Google-sub plus Kontotyp; Rolle/Aktivierung aus aktueller Galerie-Datenbank, Admin-TOTP weiterhin pro Anmeldung. Keine automatische Registrierung. SignIn-Callback stellt noch keine OAuth-Sitzung aus, sondern setzt ein zufälliges HttpOnly/Secure/SameSite=Lax-Proof-Cookie. Datenbank speichert nur dessen SHA256, gültig fünf Minuten/maximal fünf Versuche. Transaktionssperre und consumed_at verhindern doppelte Einlösung. Bestätigungsseite erzeugt auf GET keine Sitzung; Abschluss akzeptiert keine vom Browser gelieferte Identität oder Ticket.

Additive Migration120 legt ausschließlich serverseitige Google-Proof-/Identitätstabellen mit RLS an. Boot-Migration ist eingeschaltet. Unfertige Telegram-OIDC- und Passwort-Recovery-Implementierung ausgeschlossen, bestehender Credentials-Login samt TOTP-Fix unverändert. Keine Passwortresets, keine Änderungen bestehender Benutzerkonten.

## Nachweise vor Veröffentlichung

- Baseline: 984 Tests/136 Dateien grün; neue Einstieg-/Config-Regressionen zunächst rot.
- Gezielter Google-/Adminlauf: 20/20 Tests in6 Dateien gegen kurzlebiges PostgreSQL, einschließlich Erstbindung/2FA, stabilem Subject, getrennten Kontotypen, Ablauf, Versuchslimit, Inaktivität und konkurrierender Einlösung.
- Gesamtsuite: 1001/1001 Tests in141 Dateien ohne Skips, keine produktive DATABASE_URL in Tests.
- TypeScript, Diff-Prüfung und Produktionsbuild erfolgreich. Bereichslint ohne neue Warnungen/Fehler; drei vorhandene react-hooks/set-state-in-effect-Warnungen der bestehenden Loginformulare gegen HEAD per stdin-Lint exakt auf Regeln/Meldungen/Import-Zeilenversatz abgeglichen, unverändert belassen.
- Unabhängiges Source-/Sicherheitsreview ohne belegte Critical-/Important-Befunde. Bestehender Proxy-Matcher umfasst /api/auth/* nicht; kein über OAuth-Flows aggregiertes Throttle behauptet, serverseitiges Fünf-Versuche-Limit pro Proof gilt.
- Echter isolierter Produktionsserver: /login, /kunde/anmelden und /login/social dynamisch/no-store, alle ausführbaren Scripts mit passendem CSP-Nonce und pro Anfrage neuem Nonce. Providerliste exakt credentials/google/social-complete, Telegram-OIDC fehlt.

## Rollout und verbleibende Nachweisgrenze

Regulärer Prozess: GitHub-Featurebranch → PR/CI → main → Coolify. Google-Umgebungsvariablen vorbereitet, alte Produktion ignoriert sie bis zum neuen Image. Nach dem Rollout exakte Image-/Commitrevision, Gesundheit/Logs, Migration120 samt SHA/RLS, erhaltene Secrets und OAuth-Start prüfen. Kein echter Google-Code-/Session-End-to-End-Login vor tatsächlicher Bestätigung behaupten. Nutzer führt Google-Erstbindung selbst mit bereits bestehendem Passwort aus; kein Passwort/2FA-Code im Chat.

Google-Cloud-Projekt verbleibt im angezeigten Teststatus mit Branding Vintage; keine globale Umbenennung oder Veröffentlichung des gemeinsam genutzten Google-Projekts vorgenommen. Die angeforderten reinen Identitäts-Scopes sind laut Google von der Testnutzer-Allowlist-Ausnahme erfasst (https://support.google.com/cloud/answer/15549945). Markenanzeige/öffentliche Google-Freigabe sind separat nachzuziehen, falls erforderlich.

Rollback: altes Image eba1213 und Google-Runtimevariablen deaktivieren. Neue additive Tabellen können ungenutzt erhalten bleiben; keine destruktive Rückmigration oder Kontolöschung. Tatsächliche Live-Ergebnisse werden im gesonderten Audit dokumentiert.
