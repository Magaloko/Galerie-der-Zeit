// ---------------------------------------------------------------------------
// Telegram Bot API — minimaler fetch-Wrapper
// Docs: https://core.telegram.org/bots/api
// ---------------------------------------------------------------------------

const TG_BASE = "https://api.telegram.org";
const TG_API_TIMEOUT_MS = 10_000;
const TG_FILE_TIMEOUT_MS = 15_000;

export interface TelegramUser {
  id:         number;
  is_bot:     boolean;
  first_name: string;
  last_name?: string;
  username?:  string;
  language_code?: string;
  has_topics_enabled?: boolean;
  allows_users_to_create_topics?: boolean;
  supports_guest_queries?: boolean;
  supports_join_request_queries?: boolean;
}

export interface TelegramChat {
  id:    number;
  type:  "private" | "group" | "supergroup" | "channel";
  title?: string;
  username?: string;
  first_name?: string;
  last_name?:  string;
}

export interface TelegramMessage {
  message_id: number;
  from?:      TelegramUser;
  chat:       TelegramChat;
  date:       number;
  edit_date?: number;
  text?:      string;
  caption?:   string;
  reply_to_message?: {
    message_id: number;
    from?:      TelegramUser;
    text?:      string;
    caption?:   string;
    video?:     TelegramVideo;
  };
  message_thread_id?: number;
  is_topic_message?: boolean;
  media_group_id?: string;   // gesetzt wenn die Nachricht Teil eines Albums ist
  photo?:     Array<{ file_id: string; file_unique_id: string; width: number; height: number; file_size?: number }>;
  video?:     TelegramVideo;
  live_photo?: TelegramLivePhoto;
  document?:  { file_id: string; file_unique_id: string; file_name?: string; mime_type?: string; file_size?: number };
  guest_query_id?: string;
  guest_bot_caller_user?: TelegramUser;
  guest_bot_caller_chat?: TelegramChat;
}

export interface TelegramVideo {
  file_id: string;
  file_unique_id: string;
  width: number;
  height: number;
  duration: number;
  thumbnail?: { file_id: string; file_unique_id: string; width: number; height: number; file_size?: number };
  thumb?:     { file_id: string; file_unique_id: string; width: number; height: number; file_size?: number };
  file_name?: string;
  mime_type?: string;
  file_size?: number;
}

export interface TelegramLivePhoto {
  file_id: string;
  file_unique_id: string;
  duration?: number;
  width?: number;
  height?: number;
  file_size?: number;
  thumbnail?: { file_id: string; file_unique_id: string; width: number; height: number; file_size?: number };
}

export interface TelegramShippingAddress {
  country_code: string; state: string; city: string;
  street_line1: string; street_line2: string; post_code: string;
}

export interface TelegramPreCheckoutQuery {
  id:                 string;
  from:               TelegramUser;
  currency:           string;
  total_amount:       number;
  invoice_payload:    string;
  shipping_option_id?: string;
  order_info?: { name?: string; phone_number?: string; email?: string; shipping_address?: TelegramShippingAddress };
}

export interface TelegramSuccessfulPayment {
  currency:                   string;
  total_amount:               number;
  invoice_payload:            string;
  telegram_payment_charge_id: string;
  provider_payment_charge_id: string;
  order_info?: { name?: string; phone_number?: string; email?: string; shipping_address?: TelegramShippingAddress };
}

export interface TelegramCallbackQuery {
  id:       string;
  from:     TelegramUser;
  message?: TelegramMessage;
  data?:    string;
  chat_instance: string;
}

export interface TelegramUpdate {
  update_id: number;
  message?:        TelegramMessage & { successful_payment?: TelegramSuccessfulPayment };
  edited_message?: TelegramMessage;
  channel_post?:   TelegramMessage;
  edited_channel_post?: TelegramMessage;
  guest_message?:  TelegramMessage;
  callback_query?: TelegramCallbackQuery;
  pre_checkout_query?: TelegramPreCheckoutQuery;
}

/** Inline-Keyboard-Button — URL-Link, Callback-Data, oder WebApp-Launcher. */
export type InlineKeyboardButton =
  | ({ text: string; icon_custom_emoji_id?: string; style?: string } & { url:           string })
  | ({ text: string; icon_custom_emoji_id?: string; style?: string } & { callback_data: string })
  | ({ text: string; icon_custom_emoji_id?: string; style?: string } & { web_app:       { url: string } });

export type InlineKeyboardMarkup = {
  inline_keyboard: InlineKeyboardButton[][];
};

export interface TelegramThreadOptions {
  message_thread_id?: number;
}

export interface InputRichMessage {
  html?: string;
  markdown?: string;
  is_rtl?: boolean;
  skip_entity_detection?: boolean;
}

export type ChatAction =
  | "typing"
  | "upload_photo"
  | "record_video"
  | "upload_video"
  | "record_voice"
  | "upload_voice"
  | "upload_document"
  | "choose_sticker"
  | "find_location"
  | "record_video_note"
  | "upload_video_note";

async function callApi<T = unknown>(token: string, method: string, body?: object): Promise<T> {
  const r = await fetch(`${TG_BASE}/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body:   body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(TG_API_TIMEOUT_MS),
  });
  const data = await r.json();
  if (!data.ok) {
    throw new Error(`Telegram API ${method} fehlgeschlagen: ${data.description ?? r.statusText}`);
  }
  return data.result as T;
}

/** Bot-Profil-Info — zur Validierung dass der Token gültig ist */
export async function getBotInfo(token: string): Promise<TelegramUser> {
  return callApi<TelegramUser>(token, "getMe");
}

/** File-Metadaten holen (file_path für Download). */
export async function getFile(token: string, file_id: string): Promise<{ file_id: string; file_path?: string; file_size?: number }> {
  return callApi(token, "getFile", { file_id });
}

/** Telegram-Datei als Buffer herunterladen (z.B. ein gesendetes Foto).
 *  file_path kommt aus getFile(). */
export async function downloadTelegramFile(token: string, file_path: string): Promise<Buffer> {
  const r = await fetch(`${TG_BASE}/file/bot${token}/${file_path}`, {
    signal: AbortSignal.timeout(TG_FILE_TIMEOUT_MS),
  });
  if (!r.ok) throw new Error(`Telegram file download failed: HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

/** Webhook registrieren mit Secret-Path-Token.
 *  WICHTIG: allowed_updates muss callback_query enthalten damit Inline-Button-
 *  Klicks ankommen, und pre_checkout_query + successful_payment für Telegram-
 *  Payments. Ohne explizite Liste sendet Telegram alle DEFAULT-Updates —
 *  callback_query und pre_checkout_query sind aber NICHT default. */
export async function setWebhook(token: string, url: string, secret_token?: string): Promise<boolean> {
  return callApi<boolean>(token, "setWebhook", {
    url,
    secret_token,
    allowed_updates: [
      "message",
      "edited_message",
      "channel_post",
      "callback_query",
      "pre_checkout_query",
    ],
    drop_pending_updates: true,
  });
}

export async function deleteWebhook(token: string): Promise<boolean> {
  return callApi<boolean>(token, "deleteWebhook", { drop_pending_updates: true });
}

export interface WebhookInfo {
  url:           string;
  has_custom_certificate: boolean;
  pending_update_count: number;
  last_error_date?: number;
  last_error_message?: string;
}

export async function getWebhookInfo(token: string): Promise<WebhookInfo> {
  return callApi<WebhookInfo>(token, "getWebhookInfo");
}

/** Nachricht senden mit optionalem Inline-Keyboard. */
export async function sendMessage(token: string, chat_id: number | string, text: string, options?: {
  message_thread_id?: number;
  reply_to_message_id?: number;
  parse_mode?: "Markdown" | "HTML";
  reply_markup?: InlineKeyboardMarkup;
  disable_web_page_preview?: boolean;
}): Promise<TelegramMessage> {
  return callApi<TelegramMessage>(token, "sendMessage", { chat_id, text, ...options });
}

/** Bestehende Bot-Message updaten (z.B. nach Button-Klick). */
export async function editMessageText(token: string, chat_id: number | string, message_id: number, text: string, options?: {
  message_thread_id?: number;
  parse_mode?: "Markdown" | "HTML";
  rich_message?: InputRichMessage;
  reply_markup?: InlineKeyboardMarkup;
  disable_web_page_preview?: boolean;
}): Promise<TelegramMessage | boolean> {
  return callApi<TelegramMessage | boolean>(token, "editMessageText", {
    chat_id, message_id, text, ...options,
  });
}

/** Foto schicken — URL ODER file_id. Caption supports HTML.
 *  Spec: https://core.telegram.org/bots/api#sendphoto */
export async function sendPhoto(
  token: string,
  chat_id: number | string,
  photo: string,             // public URL or telegram file_id
  options?: {
    message_thread_id?: number;
    caption?:      string;
    parse_mode?:   "Markdown" | "HTML";
    reply_markup?: InlineKeyboardMarkup;
  },
): Promise<TelegramMessage> {
  return callApi<TelegramMessage>(token, "sendPhoto", {
    chat_id, photo, ...options,
  });
}

/** Video schicken — Telegram file_id oder öffentliche URL. Caption supports HTML (max 1024).
 *  Spec: https://core.telegram.org/bots/api#sendvideo */
export async function sendVideo(
  token: string,
  chat_id: number | string,
  video: string,
  options?: {
    message_thread_id?: number;
    reply_to_message_id?: number;
    caption?:           string;
    parse_mode?:        "Markdown" | "HTML";
    supports_streaming?: boolean;
    reply_markup?:      InlineKeyboardMarkup;
  },
): Promise<TelegramMessage> {
  return callApi<TelegramMessage>(token, "sendVideo", {
    chat_id,
    video,
    supports_streaming: true,
    ...options,
  });
}

async function callMultipartApi<T>(token: string, method: string, form: FormData): Promise<T> {
  const response = await fetch(`${TG_BASE}/bot${token}/${method}`, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(TG_API_TIMEOUT_MS),
  });
  const data = await response.json();
  if (!data.ok) {
    throw new Error(`Telegram API ${method} fehlgeschlagen: ${data.description ?? response.statusText}`);
  }
  return data.result as T;
}

/** Send an in-memory private document without publishing it at a URL. */
export async function sendDocumentBytes(token: string, chatId: number | string, bytes: Uint8Array,
  filename: string, mime: "application/pdf" | "text/html", caption: string): Promise<TelegramMessage> {
  if (bytes.length === 0 || bytes.length > 20 * 1024 * 1024) throw new Error("Invalid document size");
  if (!/^[a-zA-Z0-9._-]{1,120}$/.test(filename)) throw new Error("Invalid document filename");
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  const form = new FormData();
  form.set("chat_id", String(chatId));
  form.set("caption", caption.slice(0, 1024));
  form.set("document", new Blob([copy.buffer], { type: mime }), filename);
  return callMultipartApi<TelegramMessage>(token, "sendDocument", form);
}

/** Replace the photo/caption of a known channel message without a new post. */
export async function editMessageMedia(token: string, chat_id: number | string, message_id: number,
  media: { type: 'photo'; media: string; caption?: string; parse_mode?: 'HTML' },
  options?: { reply_markup?: InlineKeyboardMarkup },
): Promise<TelegramMessage | boolean> {
  return callApi<TelegramMessage | boolean>(token, 'editMessageMedia', { chat_id, message_id, media, ...options });
}

/** Public product photos by URL; albums cannot carry an inline keyboard. */
export async function sendMediaGroup(token: string, chat_id: number | string, photos: string[]): Promise<TelegramMessage[]> {
  if (photos.length < 2 || photos.length > 10) throw new Error('Telegram album requires 2 to 10 photos');
  return callApi<TelegramMessage[]>(token, 'sendMediaGroup', {
    chat_id, media: photos.map(media => ({ type: 'photo', media })),
  });
}

export async function deleteMessage(token: string, chat_id: number | string, message_id: number): Promise<boolean> {
  return callApi<boolean>(token, 'deleteMessage', { chat_id, message_id });
}

function webpBlob(photo: Uint8Array): Blob {
  const copy = new Uint8Array(photo.length);
  copy.set(photo);
  return new Blob([copy.buffer], { type: "image/webp" });
}

/** Privates Foto direkt hochladen, ohne eine öffentliche URL zu erzeugen. */
export async function sendPhotoBytes(
  token: string,
  chatId: number | string,
  photo: Uint8Array,
  caption: string,
): Promise<TelegramMessage> {
  const form = new FormData();
  form.set("chat_id", String(chatId));
  form.set("caption", caption);
  form.set("photo", webpBlob(photo), "produkt.webp");
  return callMultipartApi<TelegramMessage>(token, "sendPhoto", form);
}

/** Zwei bis zehn private Fotos als zusammenhängendes Telegram-Album hochladen. */
export async function sendMediaGroupPhotos(
  token: string,
  chatId: number | string,
  photos: Uint8Array[],
  caption: string,
): Promise<TelegramMessage[]> {
  if (photos.length < 2 || photos.length > 10) throw new Error("Telegram album requires 2 to 10 photos");
  const form = new FormData();
  form.set("chat_id", String(chatId));
  form.set("media", JSON.stringify(photos.map((_, index) => ({
    type: "photo",
    media: `attach://photo${index}`,
    ...(index === 0 ? { caption } : {}),
  }))));
  photos.forEach((photo, index) => form.set(`photo${index}`, webpBlob(photo), `produkt-${index + 1}.webp`));
  return callMultipartApi<TelegramMessage[]>(token, "sendMediaGroup", form);
}

/** Animation (GIF/MP4) schicken — für animierte Welcomes/Drops.
 *  Spec: https://core.telegram.org/bots/api#sendanimation */
export async function sendAnimation(
  token: string,
  chat_id: number | string,
  animation: string,         // public URL or file_id
  options?: {
    message_thread_id?: number;
    caption?:      string;
    parse_mode?:   "Markdown" | "HTML";
    reply_markup?: InlineKeyboardMarkup;
  },
): Promise<TelegramMessage> {
  return callApi<TelegramMessage>(token, "sendAnimation", {
    chat_id, animation, ...options,
  });
}

/** Callback-Query bestätigen (verhindert Lade-Spinner auf Inline-Button).
 *  Optional Toast-Text (kurz, max 200 Zeichen). */
export async function answerCallbackQuery(token: string, callback_query_id: string, options?: {
  text?:       string;
  show_alert?: boolean;
}): Promise<boolean> {
  return callApi<boolean>(token, "answerCallbackQuery", { callback_query_id, ...options });
}

/** Chat-Action senden (typing, upload_photo, ...), optional in ein Topic. */
export async function sendChatAction(
  token: string,
  params: {
    chat_id: number | string;
    action: ChatAction;
    message_thread_id?: number;
  },
): Promise<boolean> {
  return callApi<boolean>(token, "sendChatAction", params);
}

/** Ephemeren Text-Draft streamen. Persistiert nicht; finale Nachricht separat senden. */
export async function sendMessageDraft(
  token: string,
  params: {
    chat_id: number;
    draft_id: number;
    text: string;
    message_thread_id?: number;
    parse_mode?: "Markdown" | "HTML";
  },
): Promise<boolean> {
  return callApi<boolean>(token, "sendMessageDraft", params);
}

/** Rich Message senden. `rich_message` nutzt laut Bot API 10.1 genau HTML oder Markdown. */
export async function sendRichMessage(
  token: string,
  params: {
    chat_id: number | string;
    rich_message: InputRichMessage;
    message_thread_id?: number;
    reply_markup?: InlineKeyboardMarkup;
    disable_notification?: boolean;
    protect_content?: boolean;
  },
): Promise<TelegramMessage> {
  return callApi<TelegramMessage>(token, "sendRichMessage", params);
}

/** Ephemeren Rich-Message-Draft streamen. Persistiert nicht; finale Rich Message separat senden. */
export async function sendRichMessageDraft(
  token: string,
  params: {
    chat_id: number;
    draft_id: number;
    rich_message: InputRichMessage;
    message_thread_id?: number;
  },
): Promise<boolean> {
  return callApi<boolean>(token, "sendRichMessageDraft", params);
}

/** Live Photo senden. Telegram verlangt Video (`live_photo`) plus statisches `photo`. */
export async function sendLivePhoto(
  token: string,
  params: {
    chat_id: number | string;
    live_photo: string;
    photo: string;
    message_thread_id?: number;
    caption?: string;
    parse_mode?: "Markdown" | "HTML";
    reply_markup?: InlineKeyboardMarkup;
  },
): Promise<TelegramMessage> {
  return callApi<TelegramMessage>(token, "sendLivePhoto", params);
}

/** Telegram-Client-Menü (das „/" Menü) füllen. Aufgerufen direkt nach
 *  setWebhook in der Admin-Bot-Verbindung. Telegram cached das ~24h. */
export interface BotCommand { command: string; description: string }
export async function setMyCommands(token: string, commands: BotCommand[], scope?: { type: 'chat'; chat_id: number }): Promise<boolean> {
  return callApi<boolean>(token, "setMyCommands", { commands, ...(scope ? { scope } : {}) });
}

export async function editMessageCaption(token: string, chat_id: number | string, message_id: number, caption: string, options?: {
  parse_mode?: 'HTML' | 'Markdown';
  reply_markup?: InlineKeyboardMarkup;
}): Promise<TelegramMessage | boolean> {
  return callApi<TelegramMessage | boolean>(token, 'editMessageCaption', { chat_id, message_id, caption, ...options });
}

/** Chat-Menü-Button (links unten im Chat-Eingabefeld) auf eine WebApp setzen.
 *  Default ist „commands" (zeigt das „/" Menü). Wir überschreiben mit einem
 *  Web-App-Launcher der die Mini-App im Telegram-WebView öffnet.
 *
 *  Spec: https://core.telegram.org/bots/api#setchatmenubutton
 *
 *  Wenn chat_id weggelassen wird, gilt der Button global für alle Privat-Chats
 *  des Bots — das wollen wir hier (ein Shop für alle). */
export async function setChatMenuButton(
  token:  string,
  text:   string,
  webAppUrl: string,
  chatId?: number,
): Promise<boolean> {
  return callApi<boolean>(token, "setChatMenuButton", {
    ...(chatId !== undefined ? { chat_id: chatId } : {}),
    menu_button: {
      type:    "web_app",
      text,
      web_app: { url: webAppUrl },
    },
  });
}

/** Zurück auf Default-Button (zeigt das „/" Menü) — für „Disconnect Mini App". */
export async function resetChatMenuButton(token: string, chatId?: number): Promise<boolean> {
  return callApi<boolean>(token, "setChatMenuButton", {
    ...(chatId !== undefined ? { chat_id: chatId } : {}),
    menu_button: { type: "default" },
  });
}

/**
 * Telegram Payments — sendInvoice
 *
 * Schickt einem Chat eine native Payment-Aufforderung. Telegram zeigt sein
 * eigenes Bezahl-Sheet mit Provider-Karte/Apple-Pay/etc.
 *
 * provider_token bekommt man via BotFather → /mybots → Payments. Pro Land
 * unterschiedliche Provider: Stripe (global), KASPI (für KZ), etc.
 *
 * Spec: https://core.telegram.org/bots/api#sendinvoice
 */
export interface InvoiceLabeledPrice { label: string; amount: number }   // amount in minor units (kopejka/cent)

export async function sendInvoice(
  token: string,
  params: {
    chat_id:        number;
    message_thread_id?: number;
    title:          string;
    description:    string;
    payload:        string;                            // wird zurückgeschickt beim successful_payment, max 128 bytes
    provider_token: string;
    currency:       string;                            // ISO 4217 — "KZT", "USD", "EUR", "RUB"
    prices:         InvoiceLabeledPrice[];
    need_name?:           boolean;
    need_email?:          boolean;
    need_shipping_address?: boolean;
    is_flexible?:         boolean;
    photo_url?:           string;
    start_parameter?:     string;
  },
): Promise<TelegramMessage> {
  return callApi<TelegramMessage>(token, "sendInvoice", params);
}

/**
 * Antwort auf pre_checkout_query.
 * Wird gerufen direkt vor dem tatsächlichen Zahlungs-Abbuchen — letzte
 * Chance um Lagerbestand, Bezahl-Möglichkeit etc. zu prüfen.
 */
export async function answerPreCheckoutQuery(
  token: string,
  pre_checkout_query_id: string,
  ok: boolean,
  error_message?: string,
): Promise<boolean> {
  return callApi<boolean>(token, "answerPreCheckoutQuery", {
    pre_checkout_query_id,
    ok,
    error_message,
  });
}
