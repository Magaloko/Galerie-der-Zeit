# Kaspi Pay Setup und Abnahme

Stand: 13. Juli 2026

## Status

Der Kaspi-Redirect-Flow ist implementiert, aber **nicht produktionsreif freigegeben**.

- Checkout: `POST /api/checkout/kaspi`
- Webhook: `POST /api/payment/kaspi/webhook`
- Checkout-Antwort: `{ "checkout_url": "..." }`
- Konfiguration: Admin-Systemeinstellungen `payment_kaspi_*`
- Test-API: `https://testpay.kaspi.kz/api/v2`
- Live-API: `https://pay.kaspi.kz/api/v2`
- Provider-Aufruf: `POST /orders/create`
- Aktuelle Live-App: `https://galerie.apps.dadakaev.tech`

**Blocker:** Die aktuelle Webhook-Implementierung akzeptiert Payloads ohne Signatur und die Signaturprüfung ist bei fehlendem Webhook-Secret fail-open. Kaspi muss bis zur Codehärtung und einem echten Sandbox-Smoke deaktiviert bleiben.

Verbindliche Reife: [`docs/COMMERCE_IMPLEMENTATION_MATRIX.md`](./docs/COMMERCE_IMPLEMENTATION_MATRIX.md).

## Merchant-Voraussetzungen

Die fachlichen und vertraglichen Voraussetzungen müssen direkt mit Kaspi Business geklärt werden. Provider-Endpunkte, Signaturformat, Eventnamen und Gebühren dürfen nicht aus veralteten Beispielen übernommen werden; maßgeblich ist die zum Merchant-Vertrag gehörende Kaspi-Dokumentation.

Benötigte Werte:

- TradePoint ID
- API-Key
- separates Webhook-Secret, sofern vom Provider vorgesehen
- Test-/Live-Modus
- freigegebene Return-/Fail-/Webhook-URLs

Secrets nie in Git, Chat, Screenshots oder Dokumentation eintragen.

## Konfiguration

Die Anwendung liest Kaspi nicht aus `KASPI_*`-ENV-Variablen. Konfiguration erfolgt in den Admin-Systemeinstellungen:

| Einstellung | Zweck |
|---|---|
| `payment_kaspi_enabled` | Provider global aktiv/deaktiv |
| `payment_kaspi_mode` | `test` oder `live` |
| `payment_kaspi_trade_point_id` | Merchant TradePoint |
| `payment_kaspi_api_key` | API-Key |
| `payment_kaspi_webhook_secret` | HMAC-Secret |

Bis alle Abnahmegates erfüllt sind:

```text
payment_kaspi_enabled = false
payment_kaspi_mode = test
```

## Erforderliche Codehärtung vor Aktivierung

1. Webhook muss eine Signatur verpflichtend verlangen.
2. Fehlendes `payment_kaspi_webhook_secret` muss jeden Webhook ablehnen.
3. `timingSafeEqual` muss unterschiedliche Signaturlängen sicher als ungültig behandeln.
4. Signaturprüfung muss das vom Provider dokumentierte Rohdatenformat verwenden.
5. Event-ID beziehungsweise Provider-Order-ID muss idempotent reserviert werden.
6. Wiederholte Events dürfen weder Doppelzahlung noch doppelte Benachrichtigung auslösen.
7. `merchantOrderId`, Betrag, Währung und Provider-Order-ID müssen gegen die intern gespeicherte Order geprüft werden.
8. Unbekannte Statuswerte dürfen keine Order als bezahlt markieren.
9. Webhook-Logs dürfen keine Secrets oder vollständigen personenbezogenen Payloads enthalten.

## Sandbox-Abnahme

Erst nach der Codehärtung:

1. Admin-Konfiguration im Modus `test` speichern.
2. Eine neue KZT-Testbestellung anlegen.
3. Als Besitzer der Order `POST /api/checkout/kaspi` mit `{ "order_id": "..." }` senden.
4. HTTP 200 und `checkout_url` prüfen.
5. Provider-Testzahlung durchführen.
6. Signierten Webhook an `/api/payment/kaspi/webhook` senden.
7. Prüfen:
   - Paymentstatus genau einmal auf `paid`
   - korrekte interne und Provider-Order-ID
   - Timeline/Audit-Event genau einmal
   - keine Änderung bei Replay
8. Negative Tests:
   - keine Signatur → `403`
   - falsche Signatur → `403`
   - falsche Order/Betrag/Währung → Ablehnung
   - bereits bezahlte Order → keine zweite Mutation
   - deaktivierter Provider → Checkout/Webhook fail-closed

## Produktionsfreigabe

Live-Modus erst nach dokumentiertem Sandbox-Nachweis und ausdrücklichem Nutzer-Go:

1. Live-Credentials ausschließlich in den Admin-Systemeinstellungen hinterlegen.
2. Webhook-URL beim Provider:
   `https://galerie.apps.dadakaev.tech/api/payment/kaspi/webhook`
3. `payment_kaspi_mode=live` setzen.
4. Eine kontrollierte Mindesttransaktion durchführen.
5. Order, Payment Record, Audit/Timeline, Logs und Provider-Dashboard abgleichen.
6. Refund- und Failure-Verfahren separat dokumentieren.

Kein `docker compose restart`: Produktion läuft über Coolify. Konfigurationsänderungen nur über den tatsächlichen Admin-/Coolify-Betriebsweg und mit Post-Change-Smoke.

## Rollback

- `payment_kaspi_enabled=false`
- Kaspi im Checkout nicht mehr anbieten
- eingehende Webhooks weiterhin sicher ablehnen
- offene Orders manuell im Provider-Dashboard und Operations-Cockpit abgleichen

## Codepfade

- `src/lib/payment/kaspi.ts`
- `src/app/api/checkout/kaspi/route.ts`
- `src/app/api/payment/kaspi/webhook/route.ts`
- `src/lib/db/system-einstellungen.ts`
