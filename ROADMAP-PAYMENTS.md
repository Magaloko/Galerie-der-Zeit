# Payment-Hub: Implementierung und Restarbeit

Stand: 13. Juli 2026

Die verbindliche Detailbewertung steht in [`docs/COMMERCE_IMPLEMENTATION_MATRIX.md`](./docs/COMMERCE_IMPLEMENTATION_MATRIX.md). Eine vorhandene Route oder UI-Option bedeutet nicht, dass ein Provider produktionsbereit ist.

## Status

| Methode | Einstufung | Endpoint | Nächster Gate |
|---|---|---|---|
| Stripe Card | ⚪ implementiert, nicht als produktiv konfiguriert/abgenommen belegt | `/api/checkout/stripe` | Credentials, Webhook, Sandbox-E2E |
| Telegram Native Payments | 🟡 implementiert | `/api/telegram/checkout` | echter Provider-E2E und Replay-Prüfung |
| Kaspi | 🔴 implementiert, derzeit blockiert | `/api/checkout/kaspi` | verpflichtende Signatur, Idempotenz, Sandbox-Smoke |
| Bank Transfer | 🟡 implementiert | `/api/checkout/bank-transfer` | Stammdaten und operativer Abgleich |
| Vor Ort | 🟡 implementiert | `/api/checkout/vor-ort` | vollständige Order-Abnahme |
| Anzahlung | 🔴 teilweise vorbereitet | `/api/checkout/anzahlung` | Provider- und Lifecycle-Entscheidung |
| PayPal | ⚪ Stub/deaktiviert | `/api/checkout/paypal` | nur bei Bedarf offiziell integrieren |
| Crypto | ⚪ Stub/deaktiviert | `/api/checkout/crypto` | nur bei Bedarf signierten Provider integrieren |

Der Methoden-Picker unter `/checkout/zahlung` darf nur Provider anbieten, deren Konfiguration und Sicherheitsgates erfüllt sind.

## Gemeinsame Sicherheitsanforderungen

Jeder externe Provider benötigt vor Aktivierung:

- serverseitige Preis-, Währungs- und Ordervalidierung
- verpflichtende, fail-closed Webhook-Signaturprüfung
- Idempotenz über Provider-Event-ID
- Schutz gegen Replay und Doppelmutation
- klare Trennung von Order- und Paymentstatus
- erlaubte Statusübergänge
- Betrags- und Währungsabgleich
- sichere Secret-Verwaltung
- Redaction in Logs, Audit und Monitoring
- Sandbox-E2E
- dokumentierten Failure-, Refund- und Reconciliation-Prozess
- Deaktivierungs- und Rollbackpfad

## Datenmodell

Die frühere Migration `027_payment_methods.sql` ist Teil der bestehenden Produktionshistorie und **nicht erneut manuell anzuwenden**. Der aktuelle Produktionsstand enthält Migrationen bis `106`.

Neuere providerneutrale Payment Records und Commerce-Operations wurden additiv ergänzt. Ein interner Refund Record führt keinen externen Provider-Refund aus.

## Freigabeablauf je Provider

1. Provider in UI und Backend deaktiviert halten.
2. Vertrag, Sandbox und aktuelle Provider-Dokumentation prüfen.
3. TDD für Signatur, Replay, Betrag, Währung und Statusübergänge.
4. Sandbox-Credentials nur in geschützter Konfiguration hinterlegen.
5. Erfolgs-, Fehler-, Timeout- und Duplicate-Event-E2E ausführen.
6. Operations-/Reconciliation-Runbook testen.
7. Unabhängiges Security-Review.
8. Aktivierung erst nach ausdrücklichem Nutzer-Go.
9. Kontrollierte Produktionstransaktion und Nachkontrolle.

## Rollback

- Provider sofort serverseitig deaktivieren
- aus Checkout und Telegram entfernen
- Webhooks weiterhin sicher validieren beziehungsweise mit klarer Deaktivierungsantwort ablehnen
- offene Provider-Transaktionen gegen internes Ledger abgleichen
- keine Orders oder Payment Records löschen

## Historischer Kontext

Iteration 1 führte Payment-Methode, Paymentstatus, Metadaten und Basisflows für Bank/Vor-Ort ein. Diese Implementierung ist bereits im aktuellen Schema enthalten. Frühere Hinweise zum manuellen Ausführen von Migration `027`, zu Compose-Neustarts oder pauschalem „live“-Status sind überholt.
