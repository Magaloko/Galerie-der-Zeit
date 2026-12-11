import { describe, expect, it } from "vitest";
import {
  DirekteVerkauftMutationError,
  assertKeineDirekteVerkauftMutation,
  produktMutationBrauchtOrder,
} from "../sales-integrity";

describe("produktMutationBrauchtOrder", () => {
  it("blockiert ausschließlich direkte verkauft-Mutationen", () => {
    expect(produktMutationBrauchtOrder("verkauft")).toBe(true);
    expect(produktMutationBrauchtOrder("aktiv")).toBe(false);
    expect(produktMutationBrauchtOrder("featured")).toBe(false);
    expect(produktMutationBrauchtOrder("aktivieren")).toBe(false);
  });

  it("weist verkauft in ungeprüften Runtime-Payloads fail-closed ab", () => {
    expect(() => assertKeineDirekteVerkauftMutation({ verkauft: true }))
      .toThrow(DirekteVerkauftMutationError);
    expect(() => assertKeineDirekteVerkauftMutation({ verkauft: false }))
      .toThrow(DirekteVerkauftMutationError);
    expect(() => assertKeineDirekteVerkauftMutation({ aktiv: true })).not.toThrow();
  });
});
