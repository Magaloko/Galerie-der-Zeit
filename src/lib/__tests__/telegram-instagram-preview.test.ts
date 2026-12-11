import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  bildVerarbeiten: vi.fn(),
}));

vi.mock("@/lib/storage/upload", () => ({
  bildVerarbeiten: mocks.bildVerarbeiten,
}));

import {
  decodeHtmlEntities,
  extractEmbedImageUrl,
  extractInstagramCaptionTitle,
  extractOgImageUrl,
  fetchInstagramAutoPreview,
  isAllowedInstagramMediaUrl,
} from "@/lib/telegram/instagram-preview";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.bildVerarbeiten.mockResolvedValue({ url: "/uploads/orig.webp", url_medium: "/uploads/med.webp" });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("instagram-preview parsing & safety", () => {
  it("decodes numeric and named HTML entities", () => {
    expect(decodeHtmlEntities("&#x413;&#x430;&#x43b;&#x435;&#x440;&#x435;&#x44f; &amp; &quot;Art&quot;"))
      .toBe('Галерея & "Art"');
  });

  it("extracts og:image and cleans caption title without trailing hashtags", () => {
    const html = `
      <meta property="og:image" content="https://scontent.cdninstagram.com/v/cover.jpg?a=1&amp;b=2" />
      <meta property="og:title" content="Галерея времени on Instagram: &quot;Фарфор Meissen 1950-х #vintage #almaty&quot;" />
    `;
    expect(extractOgImageUrl(html)).toBe("https://scontent.cdninstagram.com/v/cover.jpg?a=1&b=2");
    expect(extractInstagramCaptionTitle(html)).toBe("Фарфор Meissen 1950-х");
  });

  it("extracts cover from embed HTML fallback", () => {
    const embedHtml = `<img class="EmbeddedMediaImage" src="https://scontent-vie1-1.cdninstagram.com/v/pic.jpg?oh=1&amp;oe=2" />`;
    expect(extractEmbedImageUrl(embedHtml)).toBe("https://scontent-vie1-1.cdninstagram.com/v/pic.jpg?oh=1&oe=2");
  });

  it("enforces HTTPS Instagram/Meta CDN host allowlist (SSRF protection)", () => {
    expect(isAllowedInstagramMediaUrl("https://scontent.cdninstagram.com/v/img.jpg")).toBe(true);
    expect(isAllowedInstagramMediaUrl("https://scontent.fbcdn.net/v/img.jpg")).toBe(true);
    expect(isAllowedInstagramMediaUrl("http://scontent.cdninstagram.com/v/img.jpg")).toBe(false);
    expect(isAllowedInstagramMediaUrl("https://169.254.169.254/latest/meta-data/")).toBe(false);
    expect(isAllowedInstagramMediaUrl("https://evil.example/cdninstagram.com/x.jpg")).toBe(false);
    expect(isAllowedInstagramMediaUrl("https://user:pass@scontent.cdninstagram.com/x.jpg")).toBe(false);
  });
});

describe("fetchInstagramAutoPreview", () => {
  it("downloads og:image, persists it via bildVerarbeiten, and returns cleaned title", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        text: async () =>
          `<meta property="og:image" content="https://scontent.cdninstagram.com/v/a.jpg?x=1&amp;y=2" />
           <meta property="og:title" content="Galerie on Instagram: &quot;Антикварный кувшин&quot;" />`,
      })
      .mockResolvedValueOnce({
        ok: true,
        url: "https://scontent.cdninstagram.com/v/a.jpg?x=1&y=2",
        headers: new Headers({ "content-type": "image/jpeg", "content-length": "12" }),
        arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer,
      });
    vi.stubGlobal("fetch", fetchMock);

    const res = await fetchInstagramAutoPreview("https://www.instagram.com/reel/DYsTivPCWiF/");
    expect(res).toEqual({ thumbnailUrl: "/uploads/med.webp", titel: "Антикварный кувшин" });
    expect(mocks.bildVerarbeiten).toHaveBeenCalledTimes(1);
  });

  it("falls back to embed/captioned when og:image is missing on main HTML", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, text: async () => "<html><body>no og</body></html>" })
      .mockResolvedValueOnce({
        ok: true,
        text: async () => `<img class="EmbeddedMediaImage" src="https://scontent.fbcdn.net/v/embed.jpg" />`,
      })
      .mockResolvedValueOnce({
        ok: true,
        url: "https://scontent.fbcdn.net/v/embed.jpg",
        headers: new Headers({ "content-type": "image/jpeg" }),
        arrayBuffer: async () => new Uint8Array([9, 8, 7]).buffer,
      });
    vi.stubGlobal("fetch", fetchMock);

    const res = await fetchInstagramAutoPreview("https://www.instagram.com/p/ABC123/");
    expect(res).toEqual({ thumbnailUrl: "/uploads/med.webp", titel: null });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "https://www.instagram.com/p/ABC123/embed/captioned/",
      expect.any(Object),
    );
  });

  it("fails open when Instagram fetch errors or returns non-image data", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("timeout")));
    expect(await fetchInstagramAutoPreview("https://www.instagram.com/reel/ABC123/")).toEqual({
      thumbnailUrl: null,
      titel: null,
    });
    expect(mocks.bildVerarbeiten).not.toHaveBeenCalled();
  });
});
