# Spec: Telegram Bot API 10.1 als Galerie-du-Temps-Betriebskanal

**Author:** Codex  
**Date:** 2026-06-25  
**Status:** Draft - ready for approval  
**Reviewers:** Galerie du Temps Owner, Technical Owner  
**Related plan:** `docs/superpowers/plans/2026-06-25-telegram-bot-api-10-upgrade.md`  
**Sources:**  
- https://core.telegram.org/bots/api-changelog#december-31-2025  
- https://core.telegram.org/bots/api-changelog#may-8-2026  
- https://core.telegram.org/bots/api-changelog#june-11-2026  

## Context

Galerie du Temps nutzt Telegram bereits als Shop-Mini-App, Kundenkanal,
Admin-Benachrichtigung, Produktfoto-Eingang, Zahlungsweg und Kanal-Broadcast.
Telegram Bot API 9.3 bis 10.1 erweitert Bots um private Chat-Topics,
Streaming-Drafts, Rich Messages, Guest Mode, Live Photos, Medien-Polls und
Join-Request-Flows. Diese API-Neuerungen dürfen nicht als generische
Spielwiese eingebaut werden; sie müssen dem operativen Galerie-Zweck dienen.

Der zentrale Produktfokus lautet: Der Bot soll Galerie du Temps immer in vier
Arbeitsrichtungen stärken: Verkauf, Artikelpflege, Kundenservice und
Betriebsanalyse. Jede neue API-Funktion muss mindestens einer dieser
Arbeitsrichtungen zugeordnet sein und darf bestehende Payment-, Auth-,
Webhook- und Mini-App-Flows nicht schwächen.

Der aktuelle Bot ist bereits produktiv: Slash-Menü, Mini-App, Admin- und
Customer-Verknüpfung, Telegram-Payments, Leads, Admin-Foto-Drafts, Broadcasts
und Notifications existieren. Deshalb ist ein risikoarmer Upgrade-Batch
erforderlich: zuerst kompatible Typen und Thread-Sicherheit, dann moderne
Client-Methoden, danach sichtbare Rich-/Media-Funktionen mit Fallback.

Erfolg bedeutet nicht, jede Telegram-Neuerung zu benutzen. Erfolg bedeutet,
dass die nützlichen Neuerungen zuverlässig, testbar und galerie-spezifisch
eingebunden sind, während nicht passende Neuerungen bewusst dokumentiert
ausgeschlossen bleiben.

## Functional Requirements

- FR-1: The bot upgrade MUST bind every Bot API 9.3-10.1 capability to a Galerie
purpose or explicitly defer it.

- FR-2: The bot upgrade MUST preserve private topic context via
`message_thread_id` for supported reply methods.

- FR-3: The Telegram client MUST provide tested wrappers for the selected modern
Bot API methods.

- FR-4: Rich Messages MUST serve Galerie sales, customer-service or operations
views and MUST keep HTML fallback.

- FR-5: Live Photos MUST be detected safely but MUST NOT be persisted as product
media in this batch.

- FR-6: Guest Mode, Join Request Queries, Media Polls, Managed Bots, Gifts and
Stars MUST remain deferred in this batch.

- FR-7: The implementation MUST include targeted tests for thread context, new
client wrappers and fallback behavior.

### FR-1: Galerie-Zweckbindung

FR-1.1 The implementation MUST classify every new Bot API capability into one
of these Galerie purposes: `sales`, `inventory_care`, `customer_service`,
`operations_analysis`, or `deferred`.

FR-1.2 The implementation MUST NOT expose a new bot command, webhook behavior,
or message format unless it directly supports at least one non-deferred purpose.

FR-1.3 The implementation MUST keep user-facing bot text in Russian unless the
existing flow already uses another language.

FR-1.4 The implementation MUST preserve all existing bot commands and Mini-App
entry points.

### FR-2: Private Topics and Thread Context

FR-2.1 The Telegram client types MUST support `User.has_topics_enabled`,
`User.allows_users_to_create_topics`, `Message.message_thread_id`, and
`Message.is_topic_message`.

FR-2.2 The Telegram send wrappers MUST accept optional `message_thread_id`
where supported by Telegram Bot API 9.3+ for methods used in this repo:
`sendMessage`, `editMessageText`, `sendPhoto`, `sendAnimation`,
`sendInvoice`, and `sendChatAction`.

FR-2.3 Webhook replies triggered by an incoming topic message MUST reply with
the same `message_thread_id` when the reply is sent into the same chat.

FR-2.4 Channel broadcasts MUST NOT inherit private topic IDs.

FR-2.5 Payment validation and order creation MUST NOT change when thread
support is added.

### FR-3: Modern Client Methods

FR-3.1 The Telegram client MUST add a tested `sendChatAction` wrapper.

FR-3.2 The Telegram client MUST add a tested `sendMessageDraft` wrapper.

FR-3.3 The Telegram client MUST add tested `sendRichMessage` and
`sendRichMessageDraft` wrappers using a minimal, maintainable rich-message type
subset.

FR-3.4 The Telegram client MUST add a tested `sendLivePhoto` wrapper.

FR-3.5 New wrappers MUST use the existing `callApi` behavior, including timeout
and Telegram error handling.

### FR-4: Rich Messages for Galerie Use

FR-4.1 `/sales` SHOULD use a Rich Message layout when available because it
serves operations analysis.

FR-4.2 `/orders` SHOULD use a Rich Message layout when available because it
serves customer service.

FR-4.3 `/neu` SHOULD use a Rich Message layout in private bot chats when
available because it serves sales.

FR-4.4 Rich Message usage MUST have a plain HTML fallback via existing
`sendMessage` behavior.

FR-4.5 Rich Message builders MUST be pure formatting helpers and MUST NOT run
database queries.

FR-4.6 Public Telegram channel broadcasts MAY remain plain photo/text posts if
that is more stable for Telegram clients and URL buttons.

### FR-5: Live Photos for Product Work

FR-5.1 The Telegram update types MUST support incoming `Message.live_photo`.

FR-5.2 Admin-sent Live Photos MUST be detected.

FR-5.3 Until the product media model supports Live Photos, the bot MUST NOT
store Live Photos as product media.

FR-5.4 When an admin sends a Live Photo before media persistence exists, the bot
MUST answer with a Russian instruction to send a normal product photo as well.

FR-5.5 A future Live Photo persistence implementation MUST require a separate
media-model spec.

### FR-6: Polls, Guest Mode, Join Requests and Managed Bots

FR-6.1 Guest Mode MUST be classified as `deferred` for this batch.

FR-6.2 Join Request Queries MUST be classified as `deferred` for this batch.

FR-6.3 Media Polls MUST be classified as `deferred` for this batch, except for
type definitions if needed to parse incoming updates safely.

FR-6.4 Managed Bots and bot-to-bot communication MUST be classified as
`deferred` for this batch.

FR-6.5 Deferred features MUST NOT create user-visible bot commands in this
batch.

### FR-7: Testing and Rollout

FR-7.1 The implementation MUST include unit tests for payload serialization of
each new Telegram client method.

FR-7.2 The implementation MUST include a regression test that verifies
`message_thread_id` is passed to replies when available.

FR-7.3 The implementation MUST include a regression test that verifies messages
without `message_thread_id` keep the previous payload shape.

FR-7.4 The implementation MUST include at least one test for Rich Message
fallback on Telegram API failure.

FR-7.5 The implementation MUST pass `npx tsc --noEmit`.

## Non-Functional Requirements

### NFR-1: Reliability

NFR-1.1 Existing bot flows MUST remain functional if Telegram rejects a Rich
Message, Draft, Live Photo, or Chat Action call.

NFR-1.2 Rich Message failures MUST fall back to plain HTML within the same
request flow.

NFR-1.3 Optional API upgrades MUST NOT turn a previously successful webhook
update into a 5xx response, except existing payment/idempotency failure paths.

### NFR-2: Security

NFR-2.1 Webhook secret validation MUST remain unchanged.

NFR-2.2 Admin-only features MUST continue to use existing
`benutzerByTelegramChatId` checks.

NFR-2.3 Customer commands MUST continue to scope database reads by linked
customer ID.

NFR-2.4 No new feature may expose Telegram access tokens, raw webhook secrets,
or internal database errors to users.

### NFR-3: Performance

NFR-3.1 Adding rich formatting MUST NOT add additional database queries to
`/sales`, `/orders`, or `/neu`.

NFR-3.2 Client wrapper tests MUST not call the real Telegram API.

NFR-3.3 Bot API calls MUST keep existing timeout behavior.

### NFR-4: Maintainability

NFR-4.1 Rich Message types MUST begin as a minimal subset sufficient for the
three planned Galerie views.

NFR-4.2 Broad Telegram API areas not used by Galerie workflows MUST remain
documented as deferred rather than half-implemented.

NFR-4.3 The implementation MUST keep formatting helpers separate from database
access.

## Acceptance Criteria

### AC-1: Purpose Matrix (FR-1, FR-6)

Given the upgrade is implemented, when a maintainer reads the Telegram upgrade
docs, then each Bot API 9.3-10.1 feature is mapped to `sales`,
`inventory_care`, `customer_service`, `operations_analysis`, or `deferred`.
References: FR-1, FR-6.

### AC-2: Topic Replies (FR-2)

Given an incoming private topic message with `message_thread_id = 123`, when
the bot sends a direct reply in the same chat, then the outgoing Telegram API
payload includes `message_thread_id: 123`. References: FR-2, NFR-1.

### AC-3: Non-Topic Regression (FR-2, FR-7)

Given an incoming message without `message_thread_id`, when the bot replies,
then the outgoing payload does not include `message_thread_id` and existing
tests still pass. References: FR-2, FR-7.

### AC-4: Payment Safety (FR-2)

Given a Telegram payment checkout request, when thread support is present, then
payment validation still checks payload, customer binding, stock, currency and
total amount exactly as before. References: FR-2, NFR-2.

### AC-5: Client Methods (FR-3, FR-7)

Given unit tests stub `fetch`, when `sendChatAction`, `sendMessageDraft`,
`sendRichMessage`, `sendRichMessageDraft`, and `sendLivePhoto` are called, then
each sends the expected Bot API method name and JSON payload. References: FR-3,
FR-7.

### AC-6: Rich Sales Fallback (FR-4)

Given Telegram rejects `sendRichMessage` for `/sales`, when an admin requests
`/sales`, then the bot sends the existing HTML sales message instead of failing
the command. References: FR-4, NFR-1.

### AC-7: Rich Orders Fallback (FR-4)

Given Telegram rejects `sendRichMessage` for `/orders`, when a linked customer
requests `/orders`, then the bot sends the existing HTML order list instead of
failing the command. References: FR-4, NFR-1.

### AC-8: Rich Neuheiten Fallback (FR-4)

Given Telegram rejects `sendRichMessage` for `/neu`, when a user requests
`/neu`, then the bot sends the current HTML/list response instead of failing the
command. References: FR-4, NFR-1.

### AC-9: Live Photo Guardrail (FR-5)

Given a linked admin sends a Live Photo, when no product media persistence for
Live Photos exists, then the bot does not create a product from that Live Photo
alone and asks for a normal product photo. References: FR-5, NFR-1.

### AC-10: Deferred Features Stay Invisible (FR-6)

Given the batch is deployed, when a user opens the bot command menu, then Guest
Mode, Join Request Queries, Managed Bots, Gifts and media polls do not appear as
new user-facing commands. References: FR-6, FR-1.

## Edge Cases

- EC-1: Rich Message unsupported by client/API.
- EC-2: Topic ID from callback query.
- EC-3: Channel broadcast context.
- EC-4: Telegram API timeout.
- EC-5: Live Photo from non-admin.
- EC-6: Empty Draft Text.
- EC-7: Unknown Telegram fields.

### EC-1: Rich Message unsupported by client/API

If Telegram returns a non-ok response for `sendRichMessage`, the command MUST
fall back to `sendMessage` and log the Rich Message error server-side.

### EC-2: Topic ID from callback query

If a callback query contains `message.message_thread_id`, the callback response
SHOULD reuse it for follow-up messages in that chat.

### EC-3: Channel broadcast context

If a scheduled or manual channel broadcast runs, no previous private
`message_thread_id` may be reused.

### EC-4: Telegram API timeout

If `sendChatAction`, Rich Message, Draft, or Live Photo calls time out, timeout
handling MUST follow existing Telegram client behavior.

### EC-5: Live Photo from non-admin

If a non-admin sends a Live Photo, it MUST follow the same safe behavior as
non-admin photos: no product is created and the user receives customer-service
guidance.

### EC-6: Empty Draft Text

If a draft call is made with empty text, it MAY be sent because Bot API 10.0
allows empty text for `sendMessageDraft`; tests MUST cover the intended payload.

### EC-7: Unknown Telegram fields

If Telegram sends fields from deferred feature areas, parsing MUST ignore them
unless explicitly handled.

## API Contracts

POST /bot<TOKEN>/sendMessage
POST /bot<TOKEN>/sendChatAction
POST /bot<TOKEN>/sendMessageDraft
POST /bot<TOKEN>/sendRichMessage
POST /bot<TOKEN>/sendRichMessageDraft
POST /bot<TOKEN>/sendLivePhoto

### Telegram client wrapper options

```ts
interface TelegramThreadOptions {
  message_thread_id?: number;
}

interface SendMessageOptions extends TelegramThreadOptions {
  reply_to_message_id?: number;
  parse_mode?: "Markdown" | "HTML";
  reply_markup?: InlineKeyboardMarkup;
  disable_web_page_preview?: boolean;
}

interface SendChatActionParams extends TelegramThreadOptions {
  chat_id: number | string;
  action: "typing" | "upload_photo" | "record_video" | "upload_video" |
          "record_voice" | "upload_voice" | "upload_document" |
          "choose_sticker" | "find_location" | "record_video_note" |
          "upload_video_note";
}

interface SendMessageDraftParams extends TelegramThreadOptions {
  chat_id: number | string;
  text: string;
  parse_mode?: "Markdown" | "HTML";
}

type InputRichMessage = {
  blocks: InputRichBlock[];
};

type InputRichBlock =
  | { type: "paragraph"; text: InputRichText }
  | { type: "section_heading"; text: InputRichText }
  | { type: "table"; cells: InputRichText[][] }
  | { type: "list"; items: InputRichText[] }
  | { type: "divider" };

type InputRichText =
  | string
  | { type: "text"; text: string }
  | { type: "bold"; text: InputRichText }
  | { type: "italic"; text: InputRichText }
  | { type: "code"; text: string }
  | { type: "url"; text: string; url: string };

interface SendRichMessageParams extends TelegramThreadOptions {
  chat_id: number | string;
  rich_message: InputRichMessage;
  reply_markup?: InlineKeyboardMarkup;
}

interface SendLivePhotoParams extends TelegramThreadOptions {
  chat_id: number | string;
  live_photo: string;
  caption?: string;
  parse_mode?: "Markdown" | "HTML";
  reply_markup?: InlineKeyboardMarkup;
}
```

### Internal bot context

```ts
interface TelegramReplyContext {
  botToken: string;
  chatId: number;
  messageThreadId?: number;
  telegramUserId?: number;
}
```

### Formatting fallback contract

```ts
type RichFallbackMessage = {
  rich: SendRichMessageParams["rich_message"];
  html: string;
  reply_markup?: InlineKeyboardMarkup;
};
```

## Data Models

No database migration is required for the first batch.

| Entity | Field | Type | Constraints | Purpose |
|---|---|---|---|---|
| TelegramUser | has_topics_enabled | boolean | optional | Detect private topic mode |
| TelegramUser | allows_users_to_create_topics | boolean | optional | Inform future topic management |
| TelegramMessage | message_thread_id | number | optional | Reply into same topic |
| TelegramMessage | is_topic_message | boolean | optional | Detect topic messages |
| TelegramMessage | live_photo | LivePhoto | optional | Detect Live Photos |
| TelegramUpdate | guest_message | TelegramMessage | optional | Parse deferred Guest Mode safely |
| TelegramReplyContext | messageThreadId | number | optional | Internal context propagation |

## Out of Scope

- OS-1: Guest Mode product.
- OS-2: Join Request automation.
- OS-3: Managed Bots.
- OS-4: Gift/Stars commerce.
- OS-5: Live Photo storage.
- OS-6: Media Poll campaigns.

### OS-1: Guest Mode product

Guest Mode is out of scope because Galerie does not yet have a defined
concierge or external-chat advisory workflow.

### OS-2: Join Request automation

Join Request Queries are out of scope because no private Telegram community or
channel admission flow has been specified.

### OS-3: Managed Bots

Managed Bots and bot-to-bot communication are out of scope because Galerie
currently operates one production bot.

### OS-4: Gift/Stars commerce

Gifts, Unique Gifts, Stars and paid media expansion are out of scope because
Galerie payments currently use shop checkout, Kaspi/bank/on-site paths and
Telegram Payments where already integrated.

### OS-5: Live Photo storage

Persisting Live Photos as product media is out of scope until a separate media
model spec defines storage, thumbnails, rendering and fallback behavior.

### OS-6: Media Poll campaigns

Media Poll campaigns are out of scope for this implementation batch because
they need marketing cadence, channel copy and analytics decisions.

## Implementation Plan

### Phase 1: Client and Types

1. Extend Telegram types in `src/lib/telegram/client.ts`.
2. Add `message_thread_id` to supported send options.
3. Add wrappers for `sendChatAction`, `sendMessageDraft`,
   `sendRichMessage`, `sendRichMessageDraft`, and `sendLivePhoto`.
4. Add payload tests in `src/lib/__tests__/telegram-client.test.ts`.

### Phase 2: Thread Context

1. Add `TelegramReplyContext`.
2. Update webhook helpers to extract `messageThreadId`.
3. Pass context to customer commands, admin commands and product photo handling.
4. Ensure channel broadcasts and cron notifications do not receive topic IDs.

### Phase 3: Galerie Rich Builders

1. Create `src/lib/telegram/rich-messages.ts`.
2. Build pure formatters for `/sales`, `/orders`, `/neu`.
3. Add fallback helper that tries Rich Message first and then HTML.
4. Test fallback behavior.

### Phase 4: Live Photo Guard

1. Type `live_photo`.
2. Detect admin Live Photos in webhook before normal photo handling.
3. Return guidance message without creating a product.
4. Add regression tests where practical.

### Phase 5: Verification and Deployment

1. Run targeted Telegram tests.
2. Run `npx tsc --noEmit`.
3. Run existing payment validation tests.
4. Update `PROJECT_STATE.md`.
5. Commit and push to `main`.

## Approval Notes

This spec is ready for owner approval. Once approved, implementation should be
done as one focused Telegram batch, but with commits split by phase if risk or
review size becomes too large.
