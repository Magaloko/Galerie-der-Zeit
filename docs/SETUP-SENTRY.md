# Setup: Sentry Error-Tracking

Stand: 13. Juli 2026

Sentry ist über `@sentry/nextjs` integriert, aber **fail-closed**. DSNs allein aktivieren kein Tracking. Im verifizierten Produktionscontainer waren die Enable-Schalter nicht als aktiv belegt; Sentry ist daher aktuell als deaktiviert zu betrachten.

Session Replay ist bewusst deaktiviert:

```text
replaysSessionSampleRate = 0
replaysOnErrorSampleRate = 0
```

## Aktivierung in Coolify

Server und Browser müssen separat aktiviert werden:

```bash
# Explizite Datenschutz-/Aktivierungsschalter
SENTRY_ENABLED=true
NEXT_PUBLIC_SENTRY_ENABLED=true

# DSNs
SENTRY_DSN=https://PUBLIC_KEY@SENTRY_HOST/PROJECT_ID
NEXT_PUBLIC_SENTRY_DSN=https://PUBLIC_KEY@SENTRY_HOST/PROJECT_ID

# Optional für Source-Map-Upload zur Build-Zeit
SENTRY_ORG=dein-org-slug
SENTRY_PROJECT=dein-project-slug
SENTRY_AUTH_TOKEN=dein-geheimer-build-token
```

- `SENTRY_AUTH_TOKEN` als geheime Build-Variable behandeln.
- Token nie in Git, Logs, Screenshots oder Chat kopieren.
- Client- und Server-Schalter nur nach Datenschutzfreigabe aktivieren.
- Änderung über Coolify ausrollen; kein Compose-Neustart.

## Erfasste Daten

Bei Aktivierung:

- Browserfehler und Promise-Rejections
- Serverfehler in Route Handlers, Server Actions und Server Components
- Performance-Traces mit der im Code festgelegten Sample-Rate
- strukturierte Sentry-Logs, soweit konfiguriert

Nicht aktiviert:

- Session Replay
- Default-PII (`sendDefaultPii: false`)
- Local-Variable- und Request-Body-Vollmitschnitt als Default

Vor Aktivierung neue Commerce-, Payment- und Customer-Service-Events auf PII und Secrets prüfen.

## Verifikation

Nach kontrolliertem Redeploy:

1. Server-Test über den admin-only Testpfad ausführen, sofern dieser im Zielstand vorhanden und geschützt ist.
2. Einen nicht sensitiven Client-Testfehler in einer kontrollierten Admin-Session auslösen.
3. In Sentry prüfen:
   - Issue erscheint in richtiger Environment/Release
   - Source Maps lösen Stacktrace auf
   - keine Passwörter, Tokens, Payment-Secrets oder vollständige PII
   - kein Replay vorhanden
4. Coolify-Logs auf Initialisierungs- oder Uploadfehler prüfen.

Der Test ist fehlgeschlagen, wenn Events trotz deaktivierter Schalter versendet werden oder sensible Felder enthalten.

## Konfigurationsdateien

| Datei | Zweck |
|---|---|
| `src/instrumentation.ts` | Server-/Edge-Registrierung |
| `src/instrumentation-client.ts` | Browser-Initialisierung, Replay auf 0 |
| `sentry.server.config.ts` | Node Runtime |
| `sentry.edge.config.ts` | Edge Runtime |
| `src/app/global-error.tsx` | Root Error Boundary |
| `next.config.ts` | Sentry-Wrapper/Source Maps |

## Betrieb

- `/monitoring` ist die Sentry-Tunnelroute und darf nicht versehentlich durch Proxy-Regeln blockiert werden.
- Sample-Raten nur bewusst ändern; höhere Werte erhöhen Datenvolumen und Datenschutzumfang.
- Neue Ignore-Regeln nur für nachweisbares Noise ergänzen, nicht für ungeklärte Fehler.

## Deaktivierung und Rollback

```bash
SENTRY_ENABLED=false
NEXT_PUBLIC_SENTRY_ENABLED=false
```

Danach kontrolliert redeployen und per Browser-Netzwerk/Serverlogs verifizieren, dass keine Sentry-Events mehr gesendet werden. DSNs können anschließend entfernt oder rotiert werden.
