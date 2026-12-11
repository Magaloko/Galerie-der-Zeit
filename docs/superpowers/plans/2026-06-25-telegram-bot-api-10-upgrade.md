# Plan: Telegram Bot API 10.1 Upgrade

**Status:** Draft  
**Datum:** 2026-06-25  
**Quellen:**  
- https://core.telegram.org/bots/api-changelog#december-31-2025  
- https://core.telegram.org/bots/api-changelog#may-8-2026  
- https://core.telegram.org/bots/api-changelog#june-11-2026  

## Ziel

Der Galerie-du-Temps-Telegram-Bot soll die relevanten Bot-API-Änderungen von
9.3 bis 10.1 sauber unterstützen, ohne bestehende Shop-, Payment-, Admin- und
Mini-App-Flows zu gefährden.

Der Batch soll zuerst kompatibel typisieren und vorhandenes Verhalten stabiler
machen. Neue optische oder KI-nahe Features werden erst danach gezielt an
geeigneten Stellen aktiviert.

## Nicht-Ziele

- Kein kompletter Rewrite des Bots.
- Keine Änderung an Payment-Validierung, Order-Erstellung oder WebApp-Auth.
- Keine DB-Migration nur für Telegram-API-Typen.
- Keine Rich-Message-Pflicht für alle Bot-Antworten.
- Kein Guest-Mode-Produktfeature ohne gesonderte Spezifikation.
- Keine Live-Photo-Persistenz ohne vorher geklärtes Medienmodell.

## Priorität

### P0: Kompatibilität und Thread-Sicherheit

Diese Änderungen sind klein, rückwärtskompatibel und direkt nützlich.

1. `message_thread_id` und Topic-Felder typisieren
   - `TelegramUser.has_topics_enabled?: boolean`
   - `TelegramMessage.message_thread_id?: number`
   - `TelegramMessage.is_topic_message?: boolean`

2. Send-Optionen um `message_thread_id` erweitern
   - `sendMessage`
   - `editMessageText`
   - `sendPhoto`
   - `sendAnimation`
   - `sendInvoice`

3. Webhook-Kontext einführen
   - Aus eingehender `message`, `edited_message` oder `callback_query.message`
     wird ein kleiner Kontext gebaut:
     - `chatId`
     - `messageThreadId?: number`
     - `telegramUserId?: number`
   - Antworten im privaten Topic sollen denselben `message_thread_id` nutzen.

4. Call-Sites behutsam migrieren
   - Webhook-Antworten direkt im `route.ts`.
   - `handleCustomerCommand`.
   - `handleAdminCommand`.
   - `handleAdminFoto`.
   - Telegram-Checkout nur dort, wo ein Thread-Kontext vorhanden ist.

5. Tests
   - Client-Test: `sendMessage` serialisiert `message_thread_id`.
   - Webhook-Test oder fokussierter Unit-Test: eingehende Topic-Nachricht
     führt zu Antwort mit gleicher Thread-ID.
   - Regression: normale Nachrichten ohne Thread-ID bleiben unverändert.

## P1: Moderne Bot-Client-Methoden vorbereiten

Diese Methoden werden im Client ergänzt, aber zunächst nur optional genutzt.

1. `sendChatAction`
   - Für längere KI-/Foto-/Admin-Aktionen.
   - Sofort nützlich bei Foto-Draft-Verarbeitung:
     - vor Produktfoto-Analyse `upload_photo` oder `typing`
     - vor `/sales` bzw. Datenabfragen `typing`

2. `sendMessageDraft`
   - Typisieren und als Wrapper anbieten.
   - Noch nicht breit einsetzen.
   - Später für KI-/Assistent-Antworten verwenden, damit Telegram während
     längerer Generierung einen Entwurf/Streaming-Zustand anzeigen kann.

3. `sendRichMessage` und `sendRichMessageDraft`
   - Minimal-Typen für stabile Nutzung:
     - Text-Blöcke
     - Listen
     - Tabellen
     - Bilder/Medien nur als bewusst kleiner Typ-Ausschnitt
   - Kein vollständiger Telegram-Rich-Message-Typbaum im ersten Schritt,
     wenn er zu groß oder instabil ist.

4. Tests
   - Jede neue Methode testet Methodennamen und JSON-Payload.
   - Fehlerverhalten bleibt identisch zu bestehendem `callApi`.

## P2: Galerie-spezifische Feature-Nutzung

Hier entsteht der sichtbare Nutzen für Galerie du Temps.

### 1. Rich Messages für `/sales`

**Warum:** Admin-Auswertungen sind heute Plain-HTML. Rich Messages können Umsatz,
Bestellungen und Trends lesbarer machen.

**Umsetzung:**
- Erst Fallback-HTML behalten.
- Feature-Flag intern im Code: wenn `sendRichMessage` fehlschlägt, normales
  `sendMessage`.
- Rich-Layout:
  - Titel: "Продажи"
  - Tabelle: Heute, Woche, Monat
  - Trend-Zeilen
  - Button zur Admin Mini-App

**Akzeptanz:**
- Admin bekommt bei unterstützten Clients strukturierte Ansicht.
- Bei Telegram-API-Fehler kommt weiterhin die bisherige HTML-Nachricht.

### 2. Rich Messages für `/orders`

**Warum:** Kunden sollen Bestellungen schneller scannen.

**Umsetzung:**
- Pro Order kompakte Zeile mit Nummer, Status, Betrag.
- Button zu `/tg/orders` oder Web-Profil.
- Fallback auf bestehende HTML-Liste.

**Akzeptanz:**
- Keine Änderung an Order-Query oder Berechtigungen.
- Nur Darstellungsform ändert sich.

### 3. Rich Messages für `/neu`

**Warum:** Neue Stücke sind das wichtigste Galerie-Marketing im Bot.

**Umsetzung:**
- Erst eine kuratierte Liste mit Name, Preis, Status.
- Produktbilder nur dann als Rich-/Media-Block, wenn Telegram-Clients stabil
  rendern; sonst bei vorhandener Logik bleiben.
- Kanal-Broadcast zunächst nicht auf Rich Messages umstellen, weil Kanäle und
  WebApp-Buttons andere Limits haben können.

**Akzeptanz:**
- Private Bot-Chats profitieren zuerst.
- Kanal-Broadcast bleibt stabil.

### 4. Live Photos vorbereiten

**Warum:** Schmuck, Porzellan und Vintage-Details profitieren stark von Bewegung.

**Erster Schritt:**
- `TelegramMessage.live_photo?` typisieren.
- `sendLivePhoto` im Client ergänzen.
- Eingehende Live Photos im Webhook erkennen und für Admins zunächst höflich
  beantworten: "Live Photo erkannt, bitte zusätzlich ein normales Foto senden",
  solange Produkt-Media-Persistenz nicht geklärt ist.

**Später:**
- Medienmodell für Live Photo definieren.
- Admin-Foto-Draft kann Live Photo speichern oder daraus ein Cover ableiten.

### 5. Medien-Polls für Telegram-Kanal

**Warum:** Engagement für kuratierte Auswahl.

**Vorerst nicht im Batch implementieren.**

Spätere Beispiele:
- "Какую подборку показать следующей?"
- "Какой предмет разобрать в журнале?"
- "Выберите витрину недели"

Braucht eigene Kampagnen-/Marketing-Spezifikation.

## P3: Nur beobachten

Diese API-Bereiche werden nicht direkt implementiert.

1. Guest Mode
   - Interessant für spätere Concierge-/KI-Beratung.
   - Aktuell kein klarer Galerie-Workflow.
   - Nur Typen ergänzen, falls sie in `TelegramUpdate` auftauchen.

2. Join Request Queries
   - Relevant erst bei privater Community oder Channel-Freigabe.
   - Keine aktuelle Produktanforderung.

3. Managed Bots / Bot-to-Bot
   - Zu groß für den aktuellen Betrieb.
   - Erst prüfen, falls mehrere spezialisierte Bots entstehen.

4. Gifts / Stars / Paid Media
   - Kein direkter Nutzen für Vintage-Shop-Betrieb.

## Reihenfolge der Implementierung

### Schritt 1: Typen und Client-Optionen

Dateien:
- `src/lib/telegram/client.ts`
- `src/lib/__tests__/telegram-client.test.ts`

Aufgaben:
- Topic-Felder ergänzen.
- `message_thread_id` in Send-Optionen aufnehmen.
- `sendChatAction`, `sendMessageDraft`, `sendRichMessage`,
  `sendRichMessageDraft`, `sendLivePhoto` als Wrapper ergänzen.
- Tests für Payloads.

### Schritt 2: Thread-Kontext durch Webhook reichen

Dateien:
- `src/app/api/telegram/webhook/[secret]/route.ts`
- `src/lib/telegram/customer-commands.ts`
- `src/lib/telegram/admin-commands.ts`
- `src/lib/telegram/produkt-erstellung.ts`

Aufgaben:
- Context-Typ einführen.
- Bestehende `chatId`-Kontexte um `messageThreadId?: number` erweitern.
- Antworten im selben Topic senden.
- Bestehende Call-Sites ohne Thread-ID unverändert lassen.

### Schritt 3: Fallback-sichere Rich-Message-Helfer

Neue Datei:
- `src/lib/telegram/rich-messages.ts`

Aufgaben:
- Kleine Builder für:
  - Sales-Report
  - Order-Liste
  - Neuheiten-Liste
- Jeder Builder liefert Rich-Payload plus HTML-Fallback.
- Keine DB-Queries in Buildern.

### Schritt 4: Erste sichtbare Nutzung

Dateien:
- `src/lib/telegram/admin-commands.ts`
- `src/lib/telegram/customer-commands.ts`
- `src/lib/telegram/neuheiten.ts`

Reihenfolge:
1. `/sales`
2. `/orders`
3. `/neu`

Regel:
- Wenn Rich Message fehlschlägt, immer vorhandene HTML-Nachricht senden.

### Schritt 5: Live-Photo-Erkennung

Dateien:
- `src/lib/telegram/client.ts`
- `src/app/api/telegram/webhook/[secret]/route.ts`

Aufgaben:
- `live_photo` in Message-Typ.
- Admin-Live-Photo erkennen.
- Noch nicht als Produkt-Medium speichern.
- Freundliche Antwort mit Hinweis auf normales Foto.

### Schritt 6: Dokumentation und State

Dateien:
- `PROJECT_STATE.md`
- optional `docs/telegram-bot-api-upgrade.md`

Aufgaben:
- Stand dokumentieren.
- Changelog-Eintrag mit Commit-Hash.
- Quellen und bewusst ausgeschlossene Features festhalten.

## Testplan

Mindesttests:

- `npx tsc --noEmit`
- `npx vitest run src/lib/__tests__/telegram-client.test.ts`
- `npx vitest run src/lib/__tests__/telegram-payment-validation.test.ts`
- Neue fokussierte Tests für:
  - `message_thread_id` in `sendMessage`
  - `message_thread_id` in `sendInvoice`
  - `sendChatAction` Payload
  - `sendRichMessage` Payload
  - Rich-Fallback bei API-Fehler

Optional, wenn Webhook-Test-Infrastruktur praktikabel:
- Topic-Webhook-Update simulieren.
- Erwartung: Antwort nutzt gleiche `message_thread_id`.
- Erwartung: ohne `message_thread_id` bleibt Payload unverändert.

## Risiken

- Telegram-Rich-Message-Typen sind groß. Zu breite Typisierung erhöht Wartung.
  Lösung: zuerst minimalen stabilen Subset typisieren.
- Rich Messages können clientseitig unterschiedlich aussehen.
  Lösung: Fallback auf HTML beibehalten.
- Thread-Kontext darf Channel-Broadcasts nicht beschädigen.
  Lösung: `message_thread_id` nur aus eingehenden privaten/group Messages
  übernehmen, nicht bei Kanal-Broadcasts erzwingen.
- Payments dürfen nicht angerührt werden.
  Lösung: `sendInvoice` nur optionale Thread-ID ergänzen, keine Payment-Logik ändern.

## Definition of Done

- Bestehende Bot-Flows funktionieren unverändert ohne neue ENV-Variablen.
- Topic-Antworten bleiben im richtigen `message_thread_id`.
- Neue Client-Methoden sind typisiert und getestet.
- `/sales`, `/orders`, `/neu` haben fallback-sichere Rich-Message-Nutzung oder
  sind bewusst für einen Folge-Batch zurückgestellt.
- Live Photos werden mindestens erkannt und sauber beantwortet.
- `PROJECT_STATE.md` ist aktualisiert.
- Commit ist auf `main` gepusht.
