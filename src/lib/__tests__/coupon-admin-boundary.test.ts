import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const COUPON_ROW = resolve(
  process.cwd(),
  "src/app/(admin)/admin/coupons/coupon-zeile.tsx",
);

describe("Admin-Coupon Server/Client-Grenze", () => {
  it("übergibt keinen Funktions-Prop an die Client-Komponente", () => {
    const source = readFileSync(COUPON_ROW, "utf8");

    expect(source).not.toContain("formatPreisFn");
    expect(source).toContain("wertText");
  });

  it("zeigt den Aktiv- oder Entwurfsstatus als Text", () => {
    const source = readFileSync(COUPON_ROW, "utf8");

    expect(source).toContain("Активен");
    expect(source).toContain("Черновик");
  });
});
