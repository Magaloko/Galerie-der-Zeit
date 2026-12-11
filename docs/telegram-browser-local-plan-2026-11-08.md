# Telegram-Browserlogin – ausschließlich lokale Vorbereitung

> Historischer Implementierungsplan. Aktueller autorisierter Branch-Handoff, verifizierter SSH-Remotezugang, abgeschlossene DB-Gesamtsuite und offene Review-/Buildgates: siehe `telegram-browser-codex-handoff.md`. Die damalige No-Push-Grenze wurde ausschließlich für einen eigenen Handoffbranch erweitert; Deployment bleibt untersagt.

## Grenzen und Baseline
- Kein Push, Deployment, Provider-Write, produktive Migration oder Kontowrite freigegeben.
- Alter kanonischer Dirty-Tree bleibt unberührt. Isolierter Worktree /root/GalerieDuTemps-telegram-local auf bddf880 (Recovery-Releasevorbereitung).
- Remote liefert 404 mit aktuellem GitHub-Zugang; tatsächliches Remote-HEAD daher nicht bestätigt. 1190 lokale Dateien gegen laufendes Image afd6758 geprüft: keine Abweichungen bei im Image vorhandenen Dateien, Testdateien im Image ausgeschlossen. Siehe Manifest. Vor Release Remote nochmals abgleichen.
- Live Google/credentials/social-complete vorhanden, Telegram fehlt. Nutzerkonto aktiv, superadmin, Google-Bindung und bestätigte Telegram-Bindung vorhanden. TOTP ist aktuell NICHT aktiviert; Funktion und Faktorprüfung bleiben erhalten, keine Aktivierung durch Agent.
- Google-Bindung ist aktuelle DB-Evidenz, kein neuer durchgeführter End-to-End-Login.

## Umsetzungsschritte (lokale Implementierung beauftragt)
1. Telegram-Claim-Policy test-first: ausschließlich durch Auth.js verifiziertes OIDC-Profil, positive sichere numerische Profil-id, niemals opaque sub/Username/E-Mail zur Accountsuche.
2. Additive Migration 121 erweitert nur erlaubten Proof-Provider; Migration120 unverändert. Bestehende bestätigte Bot-Bindung wird pro Anmeldung gelesen, kein automatisches Linking, Merge, Kontoerzeugung oder Rechtevergabe.
3. Auth.js OIDC-Code mit PKCE/State/Nonce, openid profile, Basic-Clientauth, ID-Token ohne UserInfo. Nur mit separaten AUTH_TELEGRAM_ID/SECRET sichtbar. Google primär, Telegram optional; Passwort und Recovery bleiben.
4. RED/GREEN, echte isolierte PostgreSQL-Tests, Gesamtsuite/Typecheck/Build und Sicherheitsprüfung. Keine produktive DATABASE_URL in lokalen Tests.
5. Separate Freigabe für Remoteabgleich/Push und Liveaktivierung; BotFather-Konfiguration anschließend durch Nutzer/freigegebenen Providerzugriff.

## Aktivierungsblocker
BotFather → galeriediutemps_bot → Login Widget: Origin https://galerie.apps.dadakaev.tech und Redirect https://galerie.apps.dadakaev.tech/api/auth/callback/telegram; Client ID/Secret sind NICHT Bot-API-Token. Client Secret privat hinterlegen, nicht im Chat. RS256 und openid profile, keine Phone-/Bot-Schreibrechte. Runtimevariablen fehlen derzeit. Externe BotFather-Einstellungen wurden nicht eingesehen/geändert.

Quelle: https://core.telegram.org/bots/telegram-login und aktuelle OIDC-Discovery (2026-11-08 gelesen).
