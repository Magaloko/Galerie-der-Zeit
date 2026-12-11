import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  kontaktKanaeleLaden: vi.fn(),
  sendMessage: vi.fn().mockResolvedValue({ message_id: 1 }),
  sendPhoto: vi.fn().mockResolvedValue({ message_id: 2 }),
  sendVideo: vi.fn().mockResolvedValue({ message_id: 3 }),
}));

vi.mock("@/lib/db", () => ({ query: mocks.query, withTransaction: vi.fn() }));
vi.mock("@/lib/db/kontakt-kanaele", () => ({ kontaktKanaeleLaden: mocks.kontaktKanaeleLaden }));
vi.mock("@/lib/site-url", () => ({ getSiteUrl: () => "https://galeriederzeit.com" }));
vi.mock("@/lib/telegram/client", () => ({
  sendMessage: mocks.sendMessage,
  sendPhoto: mocks.sendPhoto,
  sendVideo: mocks.sendVideo,
}));

import { broadcastDirectVideoInKanal, broadcastInstagramInKanal } from "@/lib/telegram/neuheiten";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.query.mockResolvedValue({
    rows: [{ access_token: "bot-tok", username: "galeriederzeit_bot" }],
  });
  mocks.kontaktKanaeleLaden.mockResolvedValue({ telegram_channel: "@galeriederzeit" });
});

describe("broadcastInstagramInKanal", () => {
  it("sends native video via sendVideo when telegram_video_file_id is attached", async () => {
    const res = await broadcastInstagramInKanal({
      permalink: "https://www.instagram.com/reel/VID1/",
      shortcode: "VID1",
      typ: "reel",
      titel: "Серебряные подсвечники",
      kategorie_name: "Декор › Подсвечники",
      telegram_video_file_id: "BAAC_FILE_ID",
    });

    expect(res).toEqual({ ok: true, mode: "video" });
    expect(mocks.sendVideo).toHaveBeenCalledWith(
      "bot-tok",
      "@galeriederzeit",
      "BAAC_FILE_ID",
      expect.objectContaining({
        parse_mode: "HTML",
        supports_streaming: true,
        caption: expect.stringContaining("Серебряные подсвечники"),
      }),
    );
    expect(mocks.sendPhoto).not.toHaveBeenCalled();
    expect(mocks.sendMessage).not.toHaveBeenCalled();
  });

  it("falls back to sendPhoto with absolute cover URL when no video is attached", async () => {
    const res = await broadcastInstagramInKanal({
      permalink: "https://www.instagram.com/reel/PHO1/",
      shortcode: "PHO1",
      typ: "reel",
      titel: "Хрустальные бокалы",
      thumbnail_url: "/uploads/cover.webp",
    });

    expect(res).toEqual({ ok: true, mode: "photo" });
    expect(mocks.sendPhoto).toHaveBeenCalledWith(
      "bot-tok",
      "@galeriederzeit",
      "https://galeriederzeit.com/uploads/cover.webp",
      expect.objectContaining({ parse_mode: "HTML" }),
    );
    expect(mocks.sendVideo).not.toHaveBeenCalled();
  });

  it("falls back cleanly to sendMessage if sendPhoto fails", async () => {
    mocks.sendPhoto.mockRejectedValueOnce(new Error("failed to get HTTP URL content"));

    const res = await broadcastInstagramInKanal({
      permalink: "https://www.instagram.com/reel/TXT1/",
      shortcode: "TXT1",
      typ: "reel",
      titel: "Фарфор",
      thumbnail_url: "/uploads/missing.webp",
    });

    expect(res).toEqual({ ok: true, mode: "text" });
    expect(mocks.sendMessage).toHaveBeenCalledWith(
      "bot-tok",
      "@galeriederzeit",
      expect.stringContaining("Фарфор"),
      expect.objectContaining({ parse_mode: "HTML" }),
    );
  });
});

describe("broadcastDirectVideoInKanal", () => {
  it("posts standalone video with streaming enabled and Mini-App catalog button", async () => {
    const res = await broadcastDirectVideoInKanal({
      videoFileId: "BAAC_DIRECT_1",
      caption: "Новинки недели",
    });

    expect(res).toEqual({ ok: true });
    expect(mocks.sendVideo).toHaveBeenCalledWith(
      "bot-tok",
      "@galeriederzeit",
      "BAAC_DIRECT_1",
      expect.objectContaining({
        caption: "Новинки недели",
        parse_mode: "HTML",
        supports_streaming: true,
        reply_markup: {
          inline_keyboard: [[{ text: "Открыть каталог Galerie →", url: "https://t.me/galeriederzeit_bot?startapp=catalog" }]],
        },
      }),
    );
  });
});
