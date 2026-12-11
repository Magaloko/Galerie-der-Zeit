# Lokaler Prüfstand Telegram-Browserlogin · 2026-11-08

> Historischer Zwischenstand. Der aktuelle Bericht `telegram-browser-codex-handoff.md` ersetzt Aussagen zu GitHub-Zugriff, Pushfreigabe und unvollständiger DB-Suite: SSH-Zugriff bestätigt, 1018/1018 Tests ohne Skips bestanden. Frische Buildversuche sind dort mit ihren tatsächlichen Fehlern dokumentiert; unabhängiges Review ist abgeschlossen, mit offenen P2/P3-Befunden in `telegram-browser-independent-review-2026-11-08.md`; keine Releasefreigabe.

## Ergebnis
Implementierung ausschließlich im separaten Worktree `/root/GalerieDuTemps-telegram-local`, Branch `feat/telegram-browser-local-20261108`, Basis bddf880. Keine Commits/Pushes/Deployments, Provideränderungen oder produktiven Migrationen/Kontowrites. Ursprünglicher Dirty-Tree unverändert erhalten.

Nutzer hat während Umsetzung erweitertes `Bereite vor und Go` erteilt; sichere Aktivierung bleibt technisch blockiert (GitHub-Repositoryzugriff 404, keine Telegram-OIDC-Clientcredentials in Liveumgebung). Kein Secret angefordert oder erfunden. Vor Release unabhängiges Review und aktueller Remoteabgleich erforderlich.

## Aktuelle Live-Evidenz
- Laufender Galeriecontainer `ifw5pynmog6mou09fo57wsk6-20261106T212343`, Imagecommit afd6758f6f68f76231ccbbf3f2d67e5598ea8fea, gestartet 2026-11-06T21:27:48Z.
- Public `/api/auth/providers`: google, social-complete, credentials; kein Telegram.
- Read-only-Transaktion: Nutzer aktiv, superadmin, bestehende Google-Bindung und bestätigte Telegram-Bindung. TOTP derzeit **nicht aktiviert**; 2FA-Fähigkeit und Prüfung unverändert erhalten. Keine Aktivierung suggerieren.
- Botname: `galeriediutemps_bot`. AUTH_GOOGLE_ID/SECRET vorhanden; AUTH_TELEGRAM_ID/SECRET fehlen. BotFather-Konfiguration selbst nicht eingesehen, daher nicht behaupten, dass dort noch kein Client besteht.
- Google-Bindung belegt erfolgte Verknüpfung; kein neuer Nutzer-End-to-End-Login in dieser Aufgabe. Vorherige Release-Dokumentation berichtet bestätigte Google-Anmeldung.
- 1190 Baselinepfade gehasht gegen laufendes Image: keine Unterschiede in dort vorhandenen Dateien; im Image fehlen insbesondere Testdateien. Details im Manifest. Remote-HEAD konnte nicht gelesen werden.

## Verifikation
- TDD: Telegram-Claimtest zunächst rot → grün; echte PostgreSQL-Tests zunächst rot wegen Google-only Constraint → grün; OIDC-/Button-/Anordnungs-/Hinweistexttests zunächst rot → grün.
- Abschließender gezielter Auth-/Recoverylauf mit kurzlebigem PostgreSQL: **37/37 Tests, 10 Dateien, keine Skips**, inkl. realem Auth.js-Adminlogin, Google-Verknüpfung, Recovery, Telegram-Bindung, unbekannte/widerrufene/unbestätigte Bindung, bestehende Adminrechte/TOTP.
- Gesamtsuite ohne DB: **762 bestanden, 256 erwartete DB-Skips, 145 Dateien (1018 Tests)**.
- Vollständiger DB-Gesamtlauf zweimal wegen Zeitlimit abgebrochen; letzter Lauf hatte DB-checkout-idempotency-Hooktimeout/31 Skips vor Abbruch. **Keine vollständige DB-Gesamtabnahme behaupten.** Wegwerfcontainer automatisch entfernt.
- `npx tsc --noEmit`, Produktionsbuild und `git diff --check` erfolgreich. Bereichslint erfolgreich. Build meldet geerbte Multi-Lockfile-/NFT-Rootwarnungen durch Worktree unter /root; kein App-Fix daran vorgenommen.
- Echter lokaler Produktionsserver mit ausschließlich Dummy-Providercredentials, nicht erreichbarer Dummy-DB: Provider google/telegram/social-complete/credentials; /login, /login/social, /passwort-vergessen HTTP200 und no-store; Passwortfelder erhalten. Kein realer Provider-/Nutzerlogin durchgeführt.
- Logs außerhalb Repo: `/root/.hermes/cache/scratch/gdt-telegram-{tests-final,unit-final,build-final,smoke-final2}.log`.

## Source-Sicherheitsprüfung (Eigenprüfung, nicht unabhängig)
- Korrigierte Assurance (unabhängiges Review, P3): TLS-gestützter Authorization-Code-Austausch und Validierung von Algorithmus/Issuer/Audience/Claims sowie PKCE/State/Nonce; nur `openid profile`, Basic-Clientauth, keine UserInfo-Abfrage. Der installierte Callback ruft `validateApplicationLevelSignature` nicht auf; eigenständige kryptographische JWKS-Signaturprüfung ist nicht nachgewiesen. Keine demonstrierte Fälschung. Siehe unabhängigen Reviewbericht.
- Nur positive sichere numerische Telegram-Profil-id; kein Matching auf opaque sub/E-Mail/Username. Bestehende bestätigte Bot-Bindung im gewählten Kontotyp, genau eine Zeile, unter Rowlock; keine Kontoeinfügung, kein Linking/Auto-Merge/Grant.
- Proof bleibt HttpOnly/Secure in Produktion, kurzlebig, gehasht, fünf Versuche, einmaliger transaktionaler Verbrauch; Browser liefert weder Identität noch Ticket zur autorisierenden Funktion.
- Admin-Aktivität/Rolle aktuell aus DB, bestehende TOTP-Prüfung bleibt pro Login erhalten. Googlepfad und Recovery unverändert.
- Migration121 erweitert nur Proof-Providerconstraint; Migration120 bytegleich zur Basis. Keine produktive Anwendung.
- **Offenes Gate:** unabhängiges Review des aktuellen Diffs und vollständiger DB-Lauf bzw. begründete Eingrenzung vor Release. Telegram-spezifische echte IdP-Code-/Tokenvalidierungs-E2E erst mit BotFather-Client und Nutzerbestätigung möglich.

## Präziser Aktivierungsbedarf
1. Gültiger bereits autorisierter GitHub-Zugang zu Magaloko/GalerieDuTemps; aktuell aktiver dadakaev10-sketch erhält 404, gespeicherter Magaloko-Zugang ungültig. Kein Push-Dry-Run mit Write.
2. BotFather → galeriediutemps_bot → Login Widget: Allowed origin `https://galerie.apps.dadakaev.tech`, Redirect `https://galerie.apps.dadakaev.tech/api/auth/callback/telegram`. OIDC Client ID/Secret privat als AUTH_TELEGRAM_ID/SECRET (nicht Bot-API-Token), Signaturalgorithmus RS256.
3. Review/Restgates → exakt geprüften aktuellen Remotebaseline abgleichen → enger regulärer PR/CI/main/Coolify-Release, separate Migration121; Readback exakter Revision, Migrationchecksum, öffentlicher Provider und Health. Bei fehlenden Telegramcredentials ist der Provider fail-closed verborgen. Google-primary-UI wäre unabhängig sinnvoll, aber kein ungeprüfter Direkt-Liverollout als Workaround für fehlenden Repositoryzugriff.
