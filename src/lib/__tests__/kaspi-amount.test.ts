import { describe, expect, it } from "vitest";
import { kaspiAmountFromCents } from "../payment/kaspi";

describe("kaspiAmountFromCents", () => {
  it("konvertiert nur exakt darstellbare ganze Tenge", () => {
    expect(kaspiAmountFromCents(12_300)).toBe(123);
    expect(() => kaspiAmountFromCents(12_345)).toThrow("ohne Rundung");
  });
});
