import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseInstagramBotMessage } from "@/lib/utils/instagram";
import { parseInstagramStart } from "@/lib/telegram/navigation";

const mocks = vi.hoisted(() => ({
  sendMessage: vi.fn().mockResolvedValue({ message_id: 100 }),
  editMessageText: vi.fn().mockResolvedValue(true),
  getFile: vi.fn().mockResolvedValue({ file_id: "f1", file_path: "photos/cover.jpg" }),
  downloadTelegramFile: vi.fn().mockResolvedValue(Buffer.from("fake-jpg-bytes")),
  bildVerarbeiten: vi.fn().mockResolvedValue({ url: "/uploads/orig.webp", url_medium: "/uploads/med.webp" }),
  fetchInstagramAutoPreview: vi.fn().mockResolvedValue({ thumbnailUrl: null, titel: null }),
  resolveInstagramShareUrl: vi.fn().mockResolvedValue(null),
  broadcastInstagramInKanal: vi.fn().mockResolvedValue({ ok: true, mode: "text" }),
  broadcastDirectVideoInKanal: vi.fn().mockResolvedValue({ ok: true }),
  auditLog: vi.fn().mockResolvedValue(undefined),
  instagramKategorienAlle: vi.fn(),
  instagramKategorienPublic: vi.fn(),
  instagramPostByShortcode: vi.fn(),
  instagramPostById: vi.fn(),
  instagramPostErstellen: vi.fn(),
  instagramPostAktualisieren: vi.fn().mockResolvedValue(undefined),
  instagramPostLoeschen: vi.fn().mockResolvedValue(undefined),
  instagramPostKanalMarkieren: vi.fn().mockResolvedValue(undefined),
  query: vi.fn(),
}));

vi.mock("@/lib/telegram/client", () => ({
  sendMessage: mocks.sendMessage,
  editMessageText: mocks.editMessageText,
  getFile: mocks.getFile,
  downloadTelegramFile: mocks.downloadTelegramFile,
}));
vi.mock("@/lib/storage/upload", () => ({ bildVerarbeiten: mocks.bildVerarbeiten }));
vi.mock("@/lib/telegram/instagram-preview", () => ({
  fetchInstagramAutoPreview: mocks.fetchInstagramAutoPreview,
  resolveInstagramShareUrl: mocks.resolveInstagramShareUrl,
}));
vi.mock("@/lib/telegram/neuheiten", () => ({
  broadcastInstagramInKanal: mocks.broadcastInstagramInKanal,
  broadcastDirectVideoInKanal: mocks.broadcastDirectVideoInKanal,
}));
vi.mock("@/lib/db/audit-log", () => ({ auditLog: mocks.auditLog }));
vi.mock("@/lib/db/instagram-archive", () => ({
  instagramKategorienAlle: mocks.instagramKategorienAlle,
  instagramKategorienPublic: mocks.instagramKategorienPublic,
  instagramPostByShortcode: mocks.instagramPostByShortcode,
  instagramPostById: mocks.instagramPostById,
  instagramPostErstellen: mocks.instagramPostErstellen,
  instagramPostAktualisieren: mocks.instagramPostAktualisieren,
  instagramPostLoeschen: mocks.instagramPostLoeschen,
  instagramPostKanalMarkieren: mocks.instagramPostKanalMarkieren,
}));
vi.mock("@/lib/db", () => ({ query: mocks.query }));

import {
  handleAdminDirectVideoPrompt,
  handleAdminInstagramCoverReply,
  handleAdminInstagramIntake,
  handleAdminInstagramVideoReply,
  handleDirectVideoCallback,
  handleInstagramCallback,
  isDirectVideoCallbackData,
  isInstagramCallbackData,
  sendAdminInstagramAddPrompt,
  sendInstagramLibraryMessage,
} from "@/lib/telegram/instagram-intake";
import { productStartDestination } from "@/lib/telegram/product-entry";

const POST_ID = "11111111-1111-4111-8111-111111111111";
const KATS = [
  { id: 1, name: "Посуда", slug: "posuda", sortierung: 10, aktiv: true, erstellt_am: "2026-01-01", anzahl: 12 },
  { id: 2, name: "Украшения", slug: "ukrasheniya", sortierung: 20, aktiv: true, erstellt_am: "2026-01-01", anzahl: 8 },
  { id: 3, name: "Скрытая", slug: "hidden", sortierung: 30, aktiv: false, erstellt_am: "2026-01-01", anzahl: 0 },
];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.instagramKategorienAlle.mockResolvedValue(KATS);
  mocks.instagramKategorienPublic.mockResolvedValue(KATS.slice(0, 2));
  mocks.fetchInstagramAutoPreview.mockResolvedValue({ thumbnailUrl: null, titel: null });
});

describe("parseInstagramBotMessage", () => {
  it("extracts reel URL, shortcode, type and optional human title", () => {
    expect(
      parseInstagramBotMessage("https://www.instagram.com/reel/ABC_123/?igsh=xyz\nСервиз Meissen 1950-х"),
    ).toEqual({
      permalink: "https://www.instagram.com/reel/ABC_123/",
      shortcode: "ABC_123",
      typ: "reel",
      titel: "Сервиз Meissen 1950-х",
    });
  });

  it("handles bare post links without title, command-prefixed links, and ignores non-Instagram text", () => {
    expect(parseInstagramBotMessage("https://instagram.com/p/XYZ99/")).toEqual({
      permalink: "https://www.instagram.com/p/XYZ99/",
      shortcode: "XYZ99",
      typ: "p",
      titel: null,
    });
    expect(parseInstagramBotMessage("/instagram instagram.com/reel/CMD123/ Ваза Вена")).toEqual({
      permalink: "https://www.instagram.com/reel/CMD123/",
      shortcode: "CMD123",
      typ: "reel",
      titel: "Ваза Вена",
    });
    expect(parseInstagramBotMessage("Привет, сколько стоит ваза?")).toBeNull();
  });
});

describe("Instagram startapp deep links", () => {
  it("parses instagram/lenta/reels and category slugs safely", async () => {
    expect(parseInstagramStart("instagram")).toEqual({});
    expect(parseInstagramStart("lenta")).toEqual({});
    expect(parseInstagramStart("reels")).toEqual({ typ: "reel" });
    expect(parseInstagramStart("ig_posuda")).toEqual({ kategorie: "posuda" });
    expect(parseInstagramStart("ig_../admin")).toBeNull();
    expect(parseInstagramStart("ig_posuda?x=1")).toBeNull();

    expect(await productStartDestination("instagram")).toBe("/tg/instagram");
    expect(await productStartDestination("reels")).toBe("/tg/instagram?typ=reel");
    expect(await productStartDestination("ig_posuda")).toBe("/tg/instagram?kat=posuda");
    expect(mocks.query).not.toHaveBeenCalled();
  });
});

describe("Bot Link-an-Bot Instagram intake", () => {
  it("creates new posts as hidden drafts (aktiv=false) and offers active category buttons", async () => {
    mocks.instagramPostByShortcode.mockResolvedValue(null);
    mocks.instagramPostErstellen.mockResolvedValue({
      id: POST_ID,
      permalink: "https://www.instagram.com/reel/ABC123/",
      shortcode: "ABC123",
      typ: "reel",
      kategorie_id: null,
      produkt_id: null,
      brand_id: null,
      titel: "Фарфор Вены",
      sortierung: 0,
      aktiv: false,
      erstellt_am: "2026-12-06",
      kanal_gepostet_am: null,
      thumbnail_url: null,
    });

    const handled = await handleAdminInstagramIntake({
      botToken: "tok",
      chatId: 99,
      siteBase: "https://galerie.example",
      text: "https://www.instagram.com/reel/ABC123/ Фарфор Вены",
    });

    expect(handled).toBe(true);
    expect(mocks.instagramPostErstellen).toHaveBeenCalledWith(
      expect.objectContaining({
        shortcode: "ABC123",
        typ: "reel",
        titel: "Фарфор Вены",
        aktiv: false,
      }),
    );

    const [, , html, options] = mocks.sendMessage.mock.calls[0];
    expect(html).toContain("черновик");
    expect(html).toContain("https://www.instagram.com/reel/ABC123/");
    const buttons = options.reply_markup.inline_keyboard.flat();
    expect(buttons).toContainEqual({ text: "📁 Посуда", callback_data: `igc:${POST_ID}:1` });
    expect(buttons).toContainEqual({ text: "📁 Украшения", callback_data: `igc:${POST_ID}:2` });
    // Inactive category must not appear as picker button
    expect(JSON.stringify(buttons)).not.toContain("Скрытая");
    // All callback_data payloads stay well below Telegram's 64-byte limit
    for (const btn of buttons) {
      if ("callback_data" in btn) expect(Buffer.byteLength(btn.callback_data, "utf8")).toBeLessThanOrEqual(64);
    }
  });

  it("auto-fetches cover and title when admin sends a bare Instagram link", async () => {
    mocks.instagramPostByShortcode.mockResolvedValue(null);
    mocks.fetchInstagramAutoPreview.mockResolvedValue({
      thumbnailUrl: "/uploads/auto-cover.webp",
      titel: "Украшения Art Deco",
    });
    mocks.instagramPostErstellen.mockResolvedValue({
      id: POST_ID,
      permalink: "https://www.instagram.com/reel/AUTO1/",
      shortcode: "AUTO1",
      typ: "reel",
      kategorie_id: null,
      produkt_id: null,
      brand_id: null,
      titel: "Украшения Art Deco",
      sortierung: 0,
      aktiv: false,
      erstellt_am: "2026-12-06",
      kanal_gepostet_am: null,
      thumbnail_url: "/uploads/auto-cover.webp",
    });

    await handleAdminInstagramIntake({
      botToken: "tok",
      chatId: 99,
      siteBase: "https://galerie.example",
      text: "https://www.instagram.com/reel/AUTO1/",
    });

    expect(mocks.fetchInstagramAutoPreview).toHaveBeenCalledWith(
      "https://www.instagram.com/reel/AUTO1/",
      { fetchCover: true, fetchTitle: true },
    );
    expect(mocks.instagramPostErstellen).toHaveBeenCalledWith(
      expect.objectContaining({
        thumbnailUrl: "/uploads/auto-cover.webp",
        titel: "Украшения Art Deco",
        aktiv: false,
      }),
    );
  });

  it("uploads attached photo as cover when admin sends photo with Instagram URL caption", async () => {
    mocks.instagramPostByShortcode.mockResolvedValue(null);
    mocks.instagramPostErstellen.mockResolvedValue({
      id: POST_ID,
      permalink: "https://www.instagram.com/p/COV1/",
      shortcode: "COV1",
      typ: "p",
      kategorie_id: null,
      produkt_id: null,
      brand_id: null,
      titel: null,
      sortierung: 0,
      aktiv: false,
      erstellt_am: "2026-12-06",
      kanal_gepostet_am: null,
      thumbnail_url: "/uploads/med.webp",
    });

    await handleAdminInstagramIntake({
      botToken: "tok",
      chatId: 99,
      siteBase: "https://galerie.example",
      text: "https://www.instagram.com/p/COV1/",
      photos: [
        { file_id: "small", width: 200, height: 200 },
        { file_id: "large", width: 1080, height: 1080 },
      ],
    });

    expect(mocks.getFile).toHaveBeenCalledWith("tok", "large");
    expect(mocks.instagramPostErstellen).toHaveBeenCalledWith(
      expect.objectContaining({ thumbnailUrl: "/uploads/med.webp", aktiv: false }),
    );
  });

  it("deduplicates existing shortcodes without creating duplicates", async () => {
    const existing = {
      id: POST_ID,
      permalink: "https://www.instagram.com/reel/DUP1/",
      shortcode: "DUP1",
      typ: "reel" as const,
      kategorie_id: 1,
      kategorie_name: "Посуда",
      produkt_id: null,
      brand_id: null,
      titel: "Старый заголовок",
      sortierung: 0,
      aktiv: true,
      erstellt_am: "2026-12-06",
      kanal_gepostet_am: null,
      thumbnail_url: null,
    };
    mocks.instagramPostByShortcode.mockResolvedValue(existing);
    mocks.instagramPostById.mockResolvedValue(existing);

    await handleAdminInstagramIntake({
      botToken: "tok",
      chatId: 99,
      siteBase: "https://galerie.example",
      text: "https://www.instagram.com/reel/DUP1/",
    });

    expect(mocks.instagramPostErstellen).not.toHaveBeenCalled();
    expect(mocks.sendMessage.mock.calls[0][2]).toContain("уже в архиве");
  });

  it("attaches cover when admin replies with a photo to a bot Instagram message", async () => {
    const existing = {
      id: POST_ID,
      permalink: "https://www.instagram.com/reel/REP1/",
      shortcode: "REP1",
      typ: "reel" as const,
      kategorie_id: null,
      produkt_id: null,
      brand_id: null,
      titel: "Брошь",
      sortierung: 0,
      aktiv: false,
      erstellt_am: "2026-12-06",
      kanal_gepostet_am: null,
      thumbnail_url: null,
    };
    mocks.instagramPostByShortcode.mockResolvedValue(existing);
    mocks.instagramPostById.mockResolvedValue({ ...existing, thumbnail_url: "/uploads/med.webp" });

    const handled = await handleAdminInstagramCoverReply({
      botToken: "tok",
      chatId: 99,
      siteBase: "https://galerie.example",
      replyToText: "Пост сохранён\nСсылка: https://www.instagram.com/reel/REP1/",
      photos: [{ file_id: "p-reply", width: 800, height: 800 }],
    });

    expect(handled).toBe(true);
    expect(mocks.instagramPostAktualisieren).toHaveBeenCalledWith(POST_ID, { thumbnailUrl: "/uploads/med.webp" });
    expect(mocks.sendMessage.mock.calls[0][2]).toContain("Обложка сохранена");
  });
});

describe("Bot Instagram callbacks", () => {
  const basePost = {
    id: POST_ID,
    permalink: "https://www.instagram.com/reel/CB1/",
    shortcode: "CB1",
    typ: "reel" as const,
    kategorie_id: null,
    kategorie_name: null,
    produkt_id: null,
    brand_id: null,
    titel: "Стекло",
    sortierung: 0,
    aktiv: false,
    erstellt_am: "2026-12-06",
    kanal_gepostet_am: null,
    thumbnail_url: null,
  };

  it("publishes draft immediately when admin taps a category button (igc)", async () => {
    mocks.instagramPostById
      .mockResolvedValueOnce(basePost)
      .mockResolvedValueOnce({ ...basePost, kategorie_id: 1, kategorie_name: "Посуда", aktiv: true });

    expect(isInstagramCallbackData(`igc:${POST_ID}:1`)).toBe(true);
    await handleInstagramCallback({
      botToken: "tok",
      chatId: 99,
      messageId: 50,
      siteBase: "https://galerie.example",
      data: `igc:${POST_ID}:1`,
    });

    expect(mocks.instagramPostAktualisieren).toHaveBeenCalledWith(POST_ID, { kategorieId: 1, aktiv: true });
    expect(mocks.editMessageText).toHaveBeenCalledWith(
      "tok",
      99,
      50,
      expect.stringContaining("Опубликовано в «Посуда»"),
      expect.objectContaining({ parse_mode: "HTML" }),
    );
  });

  it("toggles visibility, broadcasts to channel, and deletes safely", async () => {
    mocks.instagramPostById.mockResolvedValue({ ...basePost, kategorie_id: 1, kategorie_name: "Посуда", aktiv: true });

    await handleInstagramCallback({
      botToken: "tok", chatId: 99, messageId: 50, siteBase: "https://galerie.example", data: `igv:${POST_ID}:0`,
    });
    expect(mocks.instagramPostAktualisieren).toHaveBeenCalledWith(POST_ID, { aktiv: false });

    await handleInstagramCallback({
      botToken: "tok", chatId: 99, messageId: 50, siteBase: "https://galerie.example", data: `igk:${POST_ID}`,
    });
    expect(mocks.broadcastInstagramInKanal).toHaveBeenCalledTimes(1);
    expect(mocks.instagramPostKanalMarkieren).toHaveBeenCalledWith(POST_ID);

    await handleInstagramCallback({
      botToken: "tok", chatId: 99, messageId: 50, siteBase: "https://galerie.example", data: `igd:${POST_ID}`,
    });
    expect(mocks.instagramPostLoeschen).toHaveBeenCalledWith(POST_ID);
  });

  it("refreshes missing cover via igr callback", async () => {
    mocks.instagramPostById
      .mockResolvedValueOnce({ ...basePost, kategorie_id: 1, kategorie_name: "Посуда", aktiv: true, thumbnail_url: null })
      .mockResolvedValueOnce({ ...basePost, kategorie_id: 1, kategorie_name: "Посуда", aktiv: true, thumbnail_url: "/uploads/refreshed.webp" });
    mocks.fetchInstagramAutoPreview.mockResolvedValue({ thumbnailUrl: "/uploads/refreshed.webp", titel: null });

    expect(isInstagramCallbackData(`igr:${POST_ID}`)).toBe(true);
    await handleInstagramCallback({
      botToken: "tok", chatId: 99, messageId: 50, siteBase: "https://galerie.example", data: `igr:${POST_ID}`,
    });
    expect(mocks.instagramPostAktualisieren).toHaveBeenCalledWith(POST_ID, { thumbnailUrl: "/uploads/refreshed.webp" });
    expect(mocks.editMessageText).toHaveBeenCalledWith(
      "tok", 99, 50, expect.stringContaining("Обложка загружена из Instagram"), expect.any(Object),
    );
  });

  it("opens step-2 subcategory buttons when tapping a parent category (igp)", async () => {
    mocks.instagramKategorienAlle.mockResolvedValue([
      { id: 10, name: "Декор", slug: "dekor", sortierung: 10, aktiv: true, erstellt_am: "2026-01-01" },
      { id: 11, name: "Декор › Подсвечники", slug: "dekor-podsvechniki", sortierung: 11, aktiv: true, erstellt_am: "2026-01-01" },
      { id: 12, name: "Декор › Вазы", slug: "dekor-vazy", sortierung: 12, aktiv: true, erstellt_am: "2026-01-01" },
    ]);
    mocks.instagramPostById.mockResolvedValue(basePost);

    expect(isInstagramCallbackData(`igp:${POST_ID}:10`)).toBe(true);
    await handleInstagramCallback({
      botToken: "tok", chatId: 99, messageId: 50, siteBase: "https://galerie.example", data: `igp:${POST_ID}:10`,
    });

    const [, , , html, options] = mocks.editMessageText.mock.calls[0];
    expect(html).toContain("выберите подкатегорию");
    const buttons = options.reply_markup.inline_keyboard.flat();
    expect(buttons).toContainEqual({ text: "📂 Подсвечники", callback_data: `igc:${POST_ID}:11` });
    expect(buttons).toContainEqual({ text: "📂 Вазы", callback_data: `igc:${POST_ID}:12` });
    expect(buttons).toContainEqual({ text: "✓ Просто «Декор»", callback_data: `igc:${POST_ID}:10` });
  });

  it("ignores malformed post IDs without touching the database", async () => {
    await handleInstagramCallback({
      botToken: "tok", chatId: 99, messageId: 50, siteBase: "https://galerie.example", data: "igd:not-a-uuid",
    });
    expect(mocks.instagramPostById).not.toHaveBeenCalled();
    expect(mocks.instagramPostLoeschen).not.toHaveBeenCalled();
  });
});

describe("sendInstagramLibraryMessage", () => {
  it("offers direct web_app links to full feed, Reels, and each active category", async () => {
    await sendInstagramLibraryMessage({
      botToken: "tok",
      chatId: 42,
      siteBase: "https://galerie.example",
    });

    const [, , , options] = mocks.sendMessage.mock.calls[0];
    const urls = options.reply_markup.inline_keyboard
      .flat()
      .flatMap((b: { web_app?: { url: string } }) => (b.web_app ? [b.web_app.url] : []));
    expect(urls).toEqual(expect.arrayContaining([
      "https://galerie.example/tg/instagram",
      "https://galerie.example/tg/instagram?typ=reel",
      "https://galerie.example/tg/instagram?kat=posuda",
      "https://galerie.example/tg/instagram?kat=ukrasheniya",
    ]));
  });
});

describe("sendAdminInstagramAddPrompt", () => {
  it("guides the admin to paste a Reel link or video and offers a Mini-App form shortcut", async () => {
    await sendAdminInstagramAddPrompt({
      botToken: "tok",
      chatId: 99,
      siteBase: "https://galerie.example",
    });
    const [, , html, options] = mocks.sendMessage.mock.calls[0];
    expect(html).toContain("Добавить рилс");
    expect(html).toContain("видео");
    expect(options.reply_markup.inline_keyboard.flat()).toContainEqual(
      expect.objectContaining({ web_app: { url: "https://galerie.example/tg/admin/instagram?new=1" } }),
    );
  });
});

describe("Bot video intake & channel video broadcast", () => {
  const sampleVideo = {
    file_id: "BAACAgIAAxkBAAIB_vid_1",
    file_unique_id: "uniq1",
    width: 1080,
    height: 1920,
    duration: 24,
    thumbnail: { file_id: "thumb_1", file_unique_id: "tu1", width: 320, height: 568 },
  };

  it("saves telegramVideoFileId and uses video thumbnail as cover fallback on Video + Reel link", async () => {
    mocks.instagramPostByShortcode.mockResolvedValue(null);
    mocks.instagramPostErstellen.mockResolvedValue({
      id: POST_ID,
      permalink: "https://www.instagram.com/reel/VID123/",
      shortcode: "VID123",
      typ: "reel",
      kategorie_id: null,
      produkt_id: null,
      brand_id: null,
      titel: "Подсвечники",
      sortierung: 0,
      aktiv: false,
      erstellt_am: "2026-12-07",
      kanal_gepostet_am: null,
      thumbnail_url: "/uploads/med.webp",
      telegram_video_file_id: sampleVideo.file_id,
    });

    const handled = await handleAdminInstagramIntake({
      botToken: "tok",
      chatId: 99,
      siteBase: "https://galerie.example",
      text: "https://www.instagram.com/reel/VID123/\nПодсвечники",
      video: sampleVideo,
    });

    expect(handled).toBe(true);
    expect(mocks.instagramPostErstellen).toHaveBeenCalledWith(expect.objectContaining({
      shortcode: "VID123",
      telegramVideoFileId: sampleVideo.file_id,
      thumbnailUrl: "/uploads/med.webp",
      aktiv: false,
    }));
    expect(mocks.sendMessage.mock.calls[0][2]).toContain("Видео для канала: 🎬 прикреплено");
  });

  it("attaches video to an already archived post when admin sends Video + existing link", async () => {
    const existing = {
      id: POST_ID,
      permalink: "https://www.instagram.com/reel/OLD1/",
      shortcode: "OLD1",
      typ: "reel" as const,
      kategorie_id: 1,
      kategorie_name: "Посуда",
      produkt_id: null,
      brand_id: null,
      titel: "Старый рилс",
      sortierung: 0,
      aktiv: true,
      erstellt_am: "2026-12-06",
      kanal_gepostet_am: null,
      thumbnail_url: "/uploads/existing.webp",
      telegram_video_file_id: null,
    };
    mocks.instagramPostByShortcode.mockResolvedValue(existing);
    mocks.instagramPostById.mockResolvedValue({ ...existing, telegram_video_file_id: sampleVideo.file_id });

    const handled = await handleAdminInstagramIntake({
      botToken: "tok",
      chatId: 99,
      siteBase: "https://galerie.example",
      text: "https://www.instagram.com/reel/OLD1/",
      video: sampleVideo,
    });

    expect(handled).toBe(true);
    expect(mocks.instagramPostAktualisieren).toHaveBeenCalledWith(POST_ID, {
      telegramVideoFileId: sampleVideo.file_id,
    });
    expect(mocks.sendMessage.mock.calls[0][2]).toContain("Видео прикреплено к посту");
  });

  it("attaches video when admin replies with a video to a bot Instagram post card", async () => {
    const existing = {
      id: POST_ID,
      permalink: "https://www.instagram.com/reel/REP2/",
      shortcode: "REP2",
      typ: "reel" as const,
      kategorie_id: 1,
      kategorie_name: "Посуда",
      produkt_id: null,
      brand_id: null,
      titel: "Чайник",
      sortierung: 0,
      aktiv: true,
      erstellt_am: "2026-12-06",
      kanal_gepostet_am: null,
      thumbnail_url: null,
      telegram_video_file_id: null,
    };
    mocks.instagramPostByShortcode.mockResolvedValue(existing);
    mocks.instagramPostById.mockResolvedValue({
      ...existing,
      thumbnail_url: "/uploads/med.webp",
      telegram_video_file_id: sampleVideo.file_id,
    });

    const handled = await handleAdminInstagramVideoReply({
      botToken: "tok",
      chatId: 99,
      siteBase: "https://galerie.example",
      replyToText: "Пост в ленте\nСсылка: https://www.instagram.com/reel/REP2/",
      video: sampleVideo,
    });

    expect(handled).toBe(true);
    expect(mocks.instagramPostAktualisieren).toHaveBeenCalledWith(POST_ID, {
      telegramVideoFileId: sampleVideo.file_id,
      thumbnailUrl: "/uploads/med.webp",
    });
    expect(mocks.sendMessage.mock.calls[0][2]).toContain("Видео прикреплено");
  });

  it("prompts and publishes a standalone admin video directly to the channel via reply context", async () => {
    await handleAdminDirectVideoPrompt({
      botToken: "tok",
      chatId: 99,
      messageId: 777,
      caption: "Новинки с блошиного рынка",
    });

    expect(mocks.sendMessage).toHaveBeenCalledWith(
      "tok",
      99,
      expect.stringContaining("Видео готово к публикации в канал"),
      expect.objectContaining({ reply_to_message_id: 777 }),
    );
    expect(isDirectVideoCallbackData("igvid:pub")).toBe(true);
    expect(isDirectVideoCallbackData("igvid:cancel")).toBe(true);

    await handleDirectVideoCallback({
      botToken: "tok",
      chatId: 99,
      messageId: 778,
      data: "igvid:pub",
      replyToVideoFileId: sampleVideo.file_id,
      replyToCaption: "Новинки с блошиного рынка",
    });

    expect(mocks.broadcastDirectVideoInKanal).toHaveBeenCalledWith({
      videoFileId: sampleVideo.file_id,
      caption: "Новинки с блошиного рынка",
    });
    expect(mocks.editMessageText).toHaveBeenCalledWith(
      "tok",
      99,
      778,
      expect.stringContaining("Видео опубликовано в Telegram-канал"),
      expect.objectContaining({ parse_mode: "HTML" }),
    );
  });
});
