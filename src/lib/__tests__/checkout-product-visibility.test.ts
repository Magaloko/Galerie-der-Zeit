import { describe, expect, it } from "vitest";
import { produktImCheckoutKaufbar } from "../checkout/product-visibility";

describe("produktImCheckoutKaufbar", () => {
  it("erlaubt sichtbare Produkte für B2C", () => {
    expect(produktImCheckoutKaufbar("visible", "b2c")).toBe(true);
  });

  it("blockiert versteckte Produkte auch für verifizierte B2B-Kunden", () => {
    expect(produktImCheckoutKaufbar("hidden", "b2b_verified")).toBe(false);
  });

  it("blockiert Teaser-Produkte für anonyme und reguläre B2C-Kunden", () => {
    expect(produktImCheckoutKaufbar("teaser", "b2c")).toBe(false);
  });

  it("blockiert Teaser-Produkte für noch nicht freigegebene B2B-Kunden", () => {
    expect(produktImCheckoutKaufbar("teaser", "b2b_pending")).toBe(false);
    expect(produktImCheckoutKaufbar("teaser", "b2b_rejected")).toBe(false);
  });

  it("erlaubt Teaser-Produkte für verifizierte B2B-Kunden", () => {
    expect(produktImCheckoutKaufbar("teaser", "b2b_verified")).toBe(true);
  });
});
