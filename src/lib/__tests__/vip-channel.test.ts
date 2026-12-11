import { describe, expect, it } from "vitest";
import { vipChannelCaption } from "@/lib/telegram/vip-channel";

describe("VIP Telegram channel caption", () => {
  it("contains customer-facing product data but no internal source information", () => {
    const caption = vipChannelCaption({
      title: "Richard Ginori Kaffeeservice",
      description: "Für 12 Personen mit Milchkanne und Zuckerdose.\nЦена: около €350\nПродавец: частное лицо\nPlattform: Vinted https://www.vinted.at/items/123",
      vipPriceAmount: 480,
      vipPriceCurrency: "EUR",
    });

    expect(caption).toContain("Richard Ginori Kaffeeservice");
    expect(caption).toContain("Für 12 Personen");
    expect(caption).toContain("480 EUR");
    expect(caption).not.toMatch(/vinted|https?:\/\//i);
    expect(caption).not.toMatch(/Продавец|около €350/i);
  });

  it("omits the price line when no price is available", () => {
    const caption = vipChannelCaption({
      title: "Silberner Kerzenhalter",
      description: "Empire-Stil.",
      vipPriceAmount: null,
      vipPriceCurrency: null,
    });

    expect(caption).not.toContain("Preis");
    expect(caption).toContain("Bei Interesse gerne kommentieren");
  });
});
