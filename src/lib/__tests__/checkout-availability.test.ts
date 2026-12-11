import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { inventoryKonflikt, produktHoldIstAktiv } from "../checkout-availability";

describe("produktHoldIstAktiv", () => {
  const now = new Date("2026-07-15T10:00:00.000Z");

  it("erkennt nur einen in der Zukunft liegenden Hold als aktiv", () => {
    expect(produktHoldIstAktiv("2026-07-15T10:01:00.000Z", now)).toBe(true);
    expect(produktHoldIstAktiv("2026-07-15T09:59:00.000Z", now)).toBe(false);
    expect(produktHoldIstAktiv(null, now)).toBe(false);
  });

  it("liefert für jeden Availability-Konflikt den stabilen HTTP-409-Vertrag", () => {
    expect(inventoryKonflikt("Nicht verfügbar")).toEqual({
      status: 409,
      body: { error: "Nicht verfügbar", code: "INVENTORY_UNAVAILABLE" },
    });
  });

  it("verdrahtet den Commerce-Context der Web-Route auf denselben 409-Vertrag", () => {
    const routeSource = readFileSync(resolve(process.cwd(), "src/app/api/checkout/route.ts"), "utf8");
    expect(routeSource).toMatch(
      /if \(commerceContext\.unavailable_product_ids\.size > 0\) \{\s*return inventoryConflict\(/,
    );
  });

  it("verdrahtet Telegram-Availability vollständig auf denselben 409-Vertrag", () => {
    const routeSource = readFileSync(resolve(process.cwd(), "src/app/api/telegram/checkout/route.ts"), "utf8");
    expect(routeSource).toMatch(
      /if \(commerceContext\.unavailable_product_ids\.size > 0\) \{\s*return inventoryConflict\(/,
    );
    expect(routeSource.match(/return inventoryConflict\(/g)).toHaveLength(5);
  });
});
