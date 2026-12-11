import { afterEach, describe, expect, it, vi } from "vitest";

import {
  getBotInfo,
  sendChatAction,
  sendLivePhoto,
  sendMessage,
  sendMediaGroup,
  deleteMessage,
  sendMessageDraft,
  sendRichMessage,
  sendRichMessageDraft,
  sendInvoice,
  setChatMenuButton,
  resetChatMenuButton,
  editMessageCaption,
  setMyCommands,
} from "../telegram/client";

afterEach(() => vi.unstubAllGlobals());

function mockTelegramOk(result: unknown = true) {
  const fetchMock = vi.fn().mockResolvedValue({
    json: async () => ({ ok: true, result }),
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function lastBody(fetchMock: ReturnType<typeof vi.fn>): Record<string, unknown> {
  return JSON.parse(String(fetchMock.mock.calls.at(-1)?.[1]?.body ?? "{}")) as Record<string, unknown>;
}

describe("Telegram API client", () => {
  it('sends a URL album with no unsupported keyboard fields', async () => {
    const fetchMock = mockTelegramOk([{ message_id: 1 }, { message_id: 2 }]);
    await sendMediaGroup('test', '@galerie', ['https://example.test/a.jpg', 'https://example.test/b.jpg']);
    expect(fetchMock.mock.calls[0][0]).toContain('/sendMediaGroup');
    expect(lastBody(fetchMock)).toEqual({ chat_id: '@galerie', media: [
      { type: 'photo', media: 'https://example.test/a.jpg' }, { type: 'photo', media: 'https://example.test/b.jpg' },
    ] });
  });
  it.each([1, 11])('rejects %i photos before contacting Telegram', async count => {
    const fetchMock = mockTelegramOk();
    await expect(sendMediaGroup('test', '@galerie', Array(count).fill('https://example.test/a.jpg'))).rejects.toThrow('2 to 10');
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('deletes exactly the tracked image message', async () => {
    const fetchMock = mockTelegramOk();
    await deleteMessage('test', '@galerie', 123);
    expect(fetchMock.mock.calls[0][0]).toContain('/deleteMessage');
    expect(lastBody(fetchMock)).toEqual({ chat_id: '@galerie', message_id: 123 });
  });
  it('edits the caption and clears the keyboard in one Telegram request', async () => {
    const fetchMock = mockTelegramOk();
    await editMessageCaption('test', '@galerie', 10, 'Original\nПродано', { parse_mode: 'HTML', reply_markup: { inline_keyboard: [] } });
    expect(fetchMock.mock.calls[0][0]).toContain('/editMessageCaption');
    expect(lastBody(fetchMock)).toEqual({ chat_id: '@galerie', message_id: 10, caption: 'Original\nПродано', parse_mode: 'HTML', reply_markup: { inline_keyboard: [] } });
  });
  it('scopes personal command menus to the verified private chat', async () => {
    const fetchMock = mockTelegramOk();
    await setMyCommands('test', [{ command: 'start', description: 'Start' }], { type: 'chat', chat_id: 123 });
    expect(lastBody(fetchMock).scope).toEqual({ type: 'chat', chat_id: 123 });
  });
  it("setzt einen persoenlichen Admin-Menuebutton nur fuer den angegebenen Chat", async () => {
    const fetchMock = mockTelegramOk(true);

    await setChatMenuButton("test-token", "Admin", "https://example.test/tg/admin", 544821565);

    expect(fetchMock.mock.calls[0][0]).toContain("/setChatMenuButton");
    expect(lastBody(fetchMock)).toMatchObject({
      chat_id: 544821565,
      menu_button: {
        type: "web_app",
        text: "Admin",
        web_app: { url: "https://example.test/tg/admin" },
      },
    });
  });

  it("setzt beim Trennen nur den persoenlichen Menuebutton zurueck", async () => {
    const fetchMock = mockTelegramOk(true);

    await resetChatMenuButton("test-token", 544821565);

    expect(lastBody(fetchMock)).toEqual({
      chat_id: 544821565,
      menu_button: { type: "default" },
    });
  });

  it("setzt für jeden Bot-API-Aufruf ein AbortSignal", async () => {
    const fetchMock = mockTelegramOk({ id: 1, is_bot: true, first_name: "Galerie" });

    await getBotInfo("test-token");

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it("serialisiert message_thread_id bei sendMessage", async () => {
    const fetchMock = mockTelegramOk({ message_id: 1, chat: { id: 10, type: "private" }, date: 1 });

    await sendMessage("test-token", 10, "Привет", { message_thread_id: 123 });

    expect(fetchMock.mock.calls[0][0]).toContain("/sendMessage");
    expect(lastBody(fetchMock)).toMatchObject({ chat_id: 10, text: "Привет", message_thread_id: 123 });
  });

  it("laesst message_thread_id weg, wenn kein Topic-Kontext vorhanden ist", async () => {
    const fetchMock = mockTelegramOk({ message_id: 1, chat: { id: 10, type: "private" }, date: 1 });

    await sendMessage("test-token", 10, "Привет");

    expect(lastBody(fetchMock)).not.toHaveProperty("message_thread_id");
  });

  it("serialisiert sendInvoice mit message_thread_id", async () => {
    const fetchMock = mockTelegramOk({ message_id: 1, chat: { id: 10, type: "private" }, date: 1 });

    await sendInvoice("test-token", {
      chat_id: 10,
      message_thread_id: 456,
      title: "Order",
      description: "Galerie",
      payload: "p",
      provider_token: "provider",
      currency: "KZT",
      prices: [{ label: "Item", amount: 100 }],
    });

    expect(fetchMock.mock.calls[0][0]).toContain("/sendInvoice");
    expect(lastBody(fetchMock)).toMatchObject({ chat_id: 10, message_thread_id: 456, currency: "KZT" });
  });

  it("serialisiert sendChatAction", async () => {
    const fetchMock = mockTelegramOk(true);

    await sendChatAction("test-token", { chat_id: 10, action: "typing", message_thread_id: 7 });

    expect(fetchMock.mock.calls[0][0]).toContain("/sendChatAction");
    expect(lastBody(fetchMock)).toMatchObject({ chat_id: 10, action: "typing", message_thread_id: 7 });
  });

  it("serialisiert sendMessageDraft", async () => {
    const fetchMock = mockTelegramOk(true);

    await sendMessageDraft("test-token", { chat_id: 10, draft_id: 1, text: "", message_thread_id: 7 });

    expect(fetchMock.mock.calls[0][0]).toContain("/sendMessageDraft");
    expect(lastBody(fetchMock)).toMatchObject({ chat_id: 10, draft_id: 1, text: "", message_thread_id: 7 });
  });

  it("serialisiert sendRichMessage", async () => {
    const fetchMock = mockTelegramOk({ message_id: 1, chat: { id: 10, type: "private" }, date: 1 });

    await sendRichMessage("test-token", {
      chat_id: 10,
      message_thread_id: 7,
      rich_message: { html: "<h1>Продажи</h1>" },
    });

    expect(fetchMock.mock.calls[0][0]).toContain("/sendRichMessage");
    expect(lastBody(fetchMock)).toMatchObject({
      chat_id: 10,
      message_thread_id: 7,
      rich_message: { html: "<h1>Продажи</h1>" },
    });
  });

  it("serialisiert sendRichMessageDraft", async () => {
    const fetchMock = mockTelegramOk(true);

    await sendRichMessageDraft("test-token", {
      chat_id: 10,
      draft_id: 2,
      message_thread_id: 7,
      rich_message: { html: "<tg-thinking>Думаю...</tg-thinking>" },
    });

    expect(fetchMock.mock.calls[0][0]).toContain("/sendRichMessageDraft");
    expect(lastBody(fetchMock)).toMatchObject({ chat_id: 10, draft_id: 2, message_thread_id: 7 });
  });

  it("serialisiert sendLivePhoto mit Video und statischem Foto", async () => {
    const fetchMock = mockTelegramOk({ message_id: 1, chat: { id: 10, type: "private" }, date: 1 });

    await sendLivePhoto("test-token", {
      chat_id: 10,
      live_photo: "live-file-id",
      photo: "photo-file-id",
      message_thread_id: 7,
      caption: "Деталь",
    });

    expect(fetchMock.mock.calls[0][0]).toContain("/sendLivePhoto");
    expect(lastBody(fetchMock)).toMatchObject({
      chat_id: 10,
      live_photo: "live-file-id",
      photo: "photo-file-id",
      message_thread_id: 7,
      caption: "Деталь",
    });
  });
});
