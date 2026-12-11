import { describe, it, expect } from "vitest";
import { APP_MODULES, MENU_GROUP_ORDER } from "@/lib/app-modules";
import {
  defaultMenuConfig,
  partitionOperatorMenu,
  resolveLabel,
  resolveOperatorMenu,
} from "@/lib/menu-config";

const ALL = APP_MODULES.map(m => m.key);

describe("defaultMenuConfig", () => {
  it("enthält alle Module + Gruppen in MENU_GROUP_ORDER", () => {
    const c = defaultMenuConfig();
    expect(c.groups.map(g => g.key)).toEqual([...MENU_GROUP_ORDER]);
    const keys = c.groups.flatMap(g => g.modules).sort();
    expect(keys).toEqual([...ALL].sort());
  });
});

describe("resolveLabel", () => {
  it("Default-Label ohne Config", () => {
    expect(resolveLabel("bestellungen", null)).toBe("Заказы");
  });
  it("Umbenennung gewinnt", () => {
    expect(resolveLabel("bestellungen", { groups: [], moduleLabels: { bestellungen: "Продажи!" } }))
      .toBe("Продажи!");
  });
});

describe("resolveOperatorMenu", () => {
  it("ohne Config = Default-Struktur, nur aktive Keys", () => {
    const r = resolveOperatorMenu(["bestellungen", "produkte"], null);
    const flat = r.flatMap(g => g.module.map(m => m.key));
    expect(flat.sort()).toEqual(["bestellungen", "produkte"]);
    expect(r.every(g => g.module.length > 0)).toBe(true);
  });

  it("Custom-Config ändert Gruppe/Reihenfolge", () => {
    const cfg = { groups: [{ key: "Магазин", label: "Магазин", modules: ["bestellungen", "produkte"] }], moduleLabels: {} };
    const r = resolveOperatorMenu(["bestellungen", "produkte"], cfg);
    expect(r[0].key).toBe("Магазин");
    expect(r[0].module.map(m => m.key)).toEqual(["bestellungen", "produkte"]);
  });

  it("hiddenKeys entfernt Module", () => {
    const r = resolveOperatorMenu(["bestellungen", "produkte"], null, ["produkte"]);
    expect(r.flatMap(g => g.module.map(m => m.key))).not.toContain("produkte");
  });

  it("aktives Modul nicht in Config → an Default-Gruppe angehängt", () => {
    const cfg = { groups: [{ key: "Магазин", label: "Магазин", modules: [] }], moduleLabels: {} };
    const r = resolveOperatorMenu(["journal"], cfg);
    expect(r.flatMap(g => g.module.map(m => m.key))).toContain("journal");
  });

  it("unbekannter Modul-Key in Config wird ignoriert", () => {
    const cfg = { groups: [{ key: "Магазин", label: "X", modules: ["quatsch", "bestellungen"] }], moduleLabels: {} };
    const r = resolveOperatorMenu(["bestellungen"], cfg);
    expect(r.flatMap(g => g.module.map(m => m.key))).toEqual(["bestellungen"]);
  });
});

describe("partitionOperatorMenu", () => {
  it("keeps operational modules in core and moves the rest to advanced", () => {
    const groups = resolveOperatorMenu(
      ["bestellungen", "produkte", "commerce", "landing"],
      null,
    );
    const result = partitionOperatorMenu(groups);

    expect(result.coreGroups.flatMap(g => g.module.map(m => m.key)))
      .toEqual(["produkte", "bestellungen"]);
    expect(result.advancedGroups.flatMap(g => g.module.map(m => m.key)))
      .toEqual(["commerce", "landing"]);
  });

  it("does not reintroduce globally or personally filtered modules", () => {
    const groups = resolveOperatorMenu(
      ["bestellungen", "commerce", "newsletter"],
      null,
      ["newsletter"],
    );
    const result = partitionOperatorMenu(groups);
    const all = [...result.coreGroups, ...result.advancedGroups]
      .flatMap(g => g.module.map(m => m.key));

    expect(all).toEqual(["bestellungen", "commerce"]);
    expect(all).not.toContain("newsletter");
  });

  it("omits empty group copies", () => {
    const groups = resolveOperatorMenu(["bestellungen"], null);
    const result = partitionOperatorMenu(groups);

    expect(result.coreGroups).toHaveLength(1);
    expect(result.advancedGroups).toEqual([]);
  });
});
