import { describe, it, expect } from "vitest";
import { sanitizeModuleTabs, DEFAULT_MODULE_TABS } from "../app-modules";

describe("sanitizeModuleTabs", () => {
  it("ohne Allowed: gültige Keys bleiben, ungültige raus", () => {
    expect(sanitizeModuleTabs(["bestellungen", "quatsch", "kunden"]))
      .toEqual(["bestellungen", "kunden"]);
  });

  it("ohne Allowed + leer ⇒ Default-Tabs", () => {
    expect(sanitizeModuleTabs([])).toEqual([...DEFAULT_MODULE_TABS]);
  });

  it("dedupe + max 3", () => {
    expect(sanitizeModuleTabs(["leads", "leads", "kunden", "bestellungen", "rechnungen"]))
      .toEqual(["leads", "kunden", "bestellungen"]);
  });

  it("mit Allowed: nicht erlaubte Keys werden gefiltert", () => {
    expect(sanitizeModuleTabs(["bestellungen", "leads", "kunden"], ["bestellungen", "kunden"]))
      .toEqual(["bestellungen", "kunden"]);
  });

  it("mit Allowed + leer ⇒ Default-Tabs nach Allowed gefiltert", () => {
    expect(sanitizeModuleTabs([], ["bestellungen"])).toEqual(["bestellungen"]);
  });
});
