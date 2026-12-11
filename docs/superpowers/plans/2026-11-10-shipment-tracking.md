# Shipment Tracking Implementation Plan

> **For agentic workers:** Execute against the fixed interfaces below; independent DB, notification and UI domains can be implemented in parallel. Request independent review before merge.

**Goal:** Verkäufer erfasst Österreichische-Post-Tracking; Versand, Historie, Mini-App und private Bot-Nachricht stimmen überein.
**Architecture:** Gemeinsamer Versandservice mit transaktionalem Order-/Bestands-/Ereignis-/Outbox-Write. Getrennter Dispatcher beansprucht einen dauerhaften Auftrag, sendet nach Commit und protokolliert bekannte/unklare Ergebnisse. Admin- und Telegram-Verkäuferoberflächen nutzen denselben Service.
**Tech Stack:** Next16.2.6/React19, TypeScript, PostgreSQL, bestehender Telegram-Bot, Vitest/PostgreSQL und Chrome.
**Spec:** docs/superpowers/specs/2026-11-10-shipment-tracking-design.md

## Global Constraints

- Österreichische Post ist Standard, fremde Anbieter über freien HTTPS-Link.
- Tracking ist pro vorhandener Gesamtsendung/Bestellung; keine neue Teilversand- oder Carrier-API-Funktion.
- Autorisierung vor jedem Write; Kunde sieht nur eigene Order. Keine echten Kundenmeldungen in Tests.
- Keine doppelte Nachricht bei gleichem Save; unklare externe Zustellung verlangt Prüfung statt blindem Retry.
- Additive Migration126, bestehende SQL-Dateien bleiben unverändert. Kein Main-Push ohne gesondertes Live-Go.

## Review Focus

- Parallele Saves und Worker: gleiche Daten erzeugen höchstens ein Ereignis, je Order höchstens eine laufende Zustellung.
- Telegrambindung fehlt/wurde widerrufen, Benachrichtigungen deaktiviert oder Bot blockiert: ehrliches sichtbares Ergebnis, kein falscher Empfänger.
- Netzabbruch nach möglicher Annahme: uncertain, kein automatischer Doppelversand.
- Trackingkorrektur: alter Auftrag wird superseded, Ereignis bleibt nachvollziehbar, Nachricht kennzeichnet Korrektur.
- Nicht bezahlt/storniert/erstattet: keine neue Versandfreigabe; abgeschlossen bleibt abgeschlossen, Bestände nicht zweimal ausbuchen.

## Fixed Interfaces / Data Contract

Gemeinsame Typen: `src/lib/shipping/types.ts`. Normalisierung: `normalizeShipmentTracking(input)` in `src/lib/shipping/tracking.ts` liefert `{carrier,trackingNumber,trackingUrl}`.

Migration126 ergänzt `orders.tracking_carrier text` sowie:
- `sebo.order_shipping_events(id uuid PK, order_id uuid, kind text shipped|tracking_updated, old_data jsonb, new_data jsonb, actor_id text, actor_email text, created_at timestamptz)`. Payload enthält snake_case `tracking_nummer`, `tracking_url`, `tracking_carrier`, `versendet_am`, `status`.
- `sebo.order_shipping_notifications(event_id uuid PK, order_id uuid, status pending|sending|sent|failed|uncertain|unavailable|superseded, attempts integer, telegram_message_id bigint, telegram_chat_id bigint, claim_token uuid, claimed_at timestamptz, sent_at timestamptz, last_error text, next_attempt_at timestamptz, created_at timestamptz, updated_at timestamptz)`. RLS auf beiden Tabellen; eindeutiger partieller Index auf order_id WHERE status='sending'.

`recordOrderShipment(input: SaveOrderShipmentInput): Promise<{eventId:string;changed:boolean}>` und `getOrderShippingAdmin(orderId): Promise<ShippingAdminInfo>` liegen in `src/lib/db/shipping.ts`. Ordersperre zuerst, dann Notificationsperre. Nur echte Trackingänderungen erzeugen weitere Ereignisse; veraltete nicht laufende Jobs werden superseded. Bestandserfüllung für paid nutzt den bestehenden Helper innerhalb derselben Transaktion, keine zweite Abrechnung/Reservierung.

`deliverShippingNotification(eventId:string): Promise<ShippingNotificationStatus>` und `processPendingShippingNotifications(limit?:number)` liegen in `src/lib/shipping/notifications.ts`. Authentifizierter Cronendpunkt `/api/cron/shipping-notifications` und manueller Retry; Aktivierung einer Scheduled Task ist Teil einer späteren Livefreigabe.

`saveOrderShipment(input)` in `src/lib/shipping/service.ts` kombiniert Record und Dispatcher, gibt `{eventId,changed,notificationStatus}` zurück. `retryOrderShippingNotification(orderId,eventId)` prüft zugehörigen aktuellen Job; keine Wiederholung von uncertain oder superseded.

## Tasks

- [x] Trackinghelper mit Österreichischer Post, Validierung und Tests zuerst rot/grün.
- [x] Migration/DB-Service, transaktionale Historie/Outbox und echte PostgreSQL-Regressionen für Atomizität/Parallelität/Status/Bestand.
- [x] Dispatcher mit sichtbarem Fehlervertrag, bestätigtem Empfänger, sicheren Links, Claims und Tests; Cron-/Retry-Pfad.
- [x] Admin-/App-/Telegram-Verkäuferformulare und Kundenansichten an gemeinsamen Service anschließen; Timeline und Zustellergebnis anzeigen.
- [x] Bestehende Versand-/Fulfillmentpfade prüfen, Doppelbenachrichtigungen vermeiden, Header-/Rollen-/Cacheverhalten erhalten.
- [x] TypeScript/Lint, vollständige DB-Tests/Build/Browser mit isolierten Fixtures und Provider; unabhängiges Review.
- [x] PROJECT_STATE, Featurebranch/PR und genaue Freigabe-/Migrations-/Scheduled-Task-Anleitung sichern. Live erst nach ausdrücklichem Go.
