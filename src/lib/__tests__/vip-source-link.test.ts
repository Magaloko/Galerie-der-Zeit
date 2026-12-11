import { describe, expect, it } from "vitest";
import { parseVipSourceLink, VipSourceLinkError } from "@/lib/vip/source-link";

describe("parseVipSourceLink", () => {
  it.each([
    ["123-%C3%A9l%C3%A9gant-vase", "Élégant vase"],
    ["123-%D0%B2%D0%B0%D0%B7%D0%B0", "Ваза"],
    ["123-bad%ZZ-vase", "Bad%ZZ vase"],
  ])("decodes title suggestions with a malformed-escape fallback: %s", (slug, title) => {
    expect(parseVipSourceLink(`https://example.test/${slug}`).titleSuggestion).toBe(title);
  });
  it("normalisiert einen Vinted-Link und leitet einen Titel aus seinem Slug ab", () => {
    expect(parseVipSourceLink("https://www.vinted.at/items/9268815977-bougeoir-ancien")).toEqual({
      url: "https://www.vinted.at/items/9268815977-bougeoir-ancien",
      platform: "vinted",
      titleSuggestion: "Bougeoir ancien",
    });
  });

  it("entfernt Fragmente und erkennt Willhaben sowie Instagram", () => {
    expect(parseVipSourceLink("https://WWW.WILLHABEN.AT/iad/kaufen-und-verkaufen/d/123#details")).toMatchObject({
      url: "https://www.willhaben.at/iad/kaufen-und-verkaufen/d/123",
      platform: "willhaben",
    });
    expect(parseVipSourceLink("https://instagram.com/p/AntiqueLamp/").platform).toBe("instagram");
  });

  it.each([
    ["https://shop.vinted.at/items/123-lampe", "vinted"],
    ["https://www.instagram.com/p/AntiqueLamp/", "instagram"],
    ["https://fakevinted.at/items/123-lampe", "sonst"],
    ["https://notinstagram.com/p/AntiqueLamp/", "sonst"],
    ["https://example.willhaben.at.evil/item/123", "sonst"],
  ])("erkennt nur exakte Plattform-Hosts oder ihre Subdomains: %s", (raw, platform) => {
    expect(parseVipSourceLink(raw).platform).toBe(platform);
  });

  it.each([
    "http://www.vinted.at/items/9268815977-bougeoir-ancien",
    "file:///tmp/private-listing.html",
    "https://staff:secret@www.vinted.at/items/9268815977-bougeoir-ancien",
  ])("weist unsichere Quell-Links ab: %s", (raw) => {
    expect(() => parseVipSourceLink(raw)).toThrow(VipSourceLinkError);
  });
});
