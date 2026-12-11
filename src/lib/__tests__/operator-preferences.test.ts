import { describe, it, expect, beforeEach, vi } from "vitest";

const queryMock = vi.fn();
vi.mock("../db/index", () => ({ query: (...a: unknown[]) => queryMock(...a) }));

import { getOperatorPreferences } from "../db/operator-preferences";

beforeEach(() => queryMock.mockReset());

describe("getOperatorPreferences hidden_modules", () => {
  it("fehlendes Feld → []", async () => {
    queryMock.mockResolvedValue({ rows: [{ operator_preferences: { view_style: "tiles", module_tabs: [] } }] });
    const p = await getOperatorPreferences("u1");
    expect(p.hidden_modules).toEqual([]);
  });

  it("nur bekannte Modul-Keys bleiben erhalten", async () => {
    queryMock.mockResolvedValue({ rows: [{ operator_preferences: {
      view_style: "tiles", module_tabs: [], hidden_modules: ["journal", "quatsch"],
    } }] });
    const p = await getOperatorPreferences("u1");
    expect(p.hidden_modules).toContain("journal");
    expect(p.hidden_modules).not.toContain("quatsch");
  });
});

