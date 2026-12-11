import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../telegram/client", () => ({
  sendMessage: vi.fn().mockResolvedValue({ message_id: 1, chat: { id: 10, type: "private" }, date: 1 }),
  sendRichMessage: vi.fn().mockResolvedValue({ message_id: 2, chat: { id: 10, type: "private" }, date: 1 }),
}));

import { sendMessage, sendRichMessage } from "../telegram/client";
import { sendRichMessageWithFallback } from "../telegram/rich-messages";

const sendMessageMock = vi.mocked(sendMessage);
const sendRichMessageMock = vi.mocked(sendRichMessage);

beforeEach(() => {
  sendMessageMock.mockClear();
  sendRichMessageMock.mockClear();
});

describe("Telegram Rich Messages", () => {
  it("sendet Rich Message mit Thread-Kontext", async () => {
    await sendRichMessageWithFallback("token", 10, {
      rich: { html: "<h2>Продажи</h2>" },
      html: "<b>Продажи</b>",
    }, { message_thread_id: 123 });

    expect(sendRichMessageMock).toHaveBeenCalledWith("token", {
      chat_id: 10,
      message_thread_id: 123,
      rich_message: { html: "<h2>Продажи</h2>" },
      reply_markup: undefined,
    });
    expect(sendMessageMock).not.toHaveBeenCalled();
  });

  it("faellt bei Telegram-Fehler auf HTML zurueck", async () => {
    sendRichMessageMock.mockRejectedValueOnce(new Error("unsupported"));

    await sendRichMessageWithFallback("token", 10, {
      rich: { html: "<h2>Продажи</h2>" },
      html: "<b>Продажи</b>",
      disable_web_page_preview: true,
    }, { message_thread_id: 123 });

    expect(sendMessageMock).toHaveBeenCalledWith("token", 10, "<b>Продажи</b>", {
      message_thread_id: 123,
      parse_mode: "HTML",
      reply_markup: undefined,
      disable_web_page_preview: true,
    });
  });
});
