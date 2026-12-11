import { describe, expect, it } from "vitest";
import {
  calculateSourcingMetrics,
  detectSourcingPlatform,
  parseSourcingForm,
} from "@/lib/sourcing";

describe("detectSourcingPlatform", () => {
  it.each([
    ["https://www.vinted.at/items/123", "vinted"],
    ["https://www.willhaben.at/iad/kaufen-und-verkaufen/d/123", "willhaben"],
    ["https://instagram.com/p/abc", "instagram"],
    ["https://example.org/object/1", "sonst"],
  ])("erkennt %s als %s", (url, expected) => {
    expect(detectSourcingPlatform(url)).toBe(expected);
  });
});

describe("calculateSourcingMetrics", () => {
  it("berechnet gemischte Währungen über Kurs-Snapshots", () => {
    expect(calculateSourcingMetrics({
      asking_price: 100,
      asking_rate_to_kzt: 540,
      shipping_cost: 10,
      shipping_rate_to_kzt: 540,
      estimated_sale_price: 100_000,
      sale_rate_to_kzt: 1,
    })).toEqual({
      asking_kzt: 54_000,
      shipping_kzt: 5_400,
      total_cost_kzt: 59_400,
      sale_kzt: 100_000,
      profit_kzt: 40_600,
      margin_percent: 40.6,
    });
  });

  it("erlaubt eine negative Marge", () => {
    expect(calculateSourcingMetrics({
      asking_price: 100,
      asking_rate_to_kzt: 1,
      shipping_cost: 20,
      shipping_rate_to_kzt: 1,
      estimated_sale_price: 80,
      sale_rate_to_kzt: 1,
    }).profit_kzt).toBe(-40);
  });
});

describe("parseSourcingForm", () => {
  const valid = () => {
    const form = new FormData();
    for (const [key, value] of Object.entries({
      source_url: "https://www.vinted.at/items/123",
      titel: "Villeroy & Boch Service",
      source_platform: "auto",
      asking_price: "100",
      asking_currency: "EUR",
      shipping_cost: "",
      shipping_currency: "",
      estimated_sale_price: "100000",
      sale_currency: "KZT",
      status: "candidate",
      notizen: "",
    })) form.set(key, value);
    return form;
  };

  it("erkennt Plattform und setzt leeren Versand auf null Währung/0", () => {
    const parsed = parseSourcingForm(valid());
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.source_platform).toBe("vinted");
      expect(parsed.data.shipping_cost).toBe(0);
      expect(parsed.data.shipping_currency).toBe("EUR");
    }
  });

  it("respektiert manuelle Plattformwahl", () => {
    const form = valid();
    form.set("source_platform", "privat");
    const parsed = parseSourcingForm(form);
    expect(parsed.success && parsed.data.source_platform).toBe("privat");
  });

  it.each([
    ["source_url", "/relative"],
    ["asking_price", "0"],
    ["asking_price", "-1"],
    ["estimated_sale_price", "0"],
    ["status", "unknown"],
  ])("weist %s=%s ab", (key, value) => {
    const form = valid();
    form.set(key, value);
    expect(parseSourcingForm(form).success).toBe(false);
  });
});
