import { describe, expect, it } from "vitest";
import { resolveTelegramAdminMenu } from "@/lib/telegram/admin-menu";

describe("resolveTelegramAdminMenu", () => {
  it("hides B2B even if a saved menu contains it", () => {
    const groups = resolveTelegramAdminMenu(["b2b", "bestellungen"], {
      groups: [{ key: "Клиенты", label: "Клиенты", modules: ["b2b", "bestellungen"] }], moduleLabels: {},
    });
    expect(groups.flatMap(group => group.module.map(item => item.key))).toEqual(["bestellungen"]);
  });
  it('routes existing CRM tasks to the native queue', () => {
    expect(resolveTelegramAdminMenu(['crm-tasks'], null).flatMap(g => g.module)[0]).toMatchObject({ href: '/tg/admin/tasks', kind: 'native' });
  });
  it("nutzt Operator-Menü-Reihenfolge und Labels", () => {
    const groups = resolveTelegramAdminMenu(
      ["bestellungen", "produkte"],
      {
        groups: [
          { key: "Каталог", label: "Mobile меню", modules: ["produkte", "bestellungen"] },
        ],
        moduleLabels: { bestellungen: "Продажи сейчас" },
      },
    );

    expect(groups[0].label).toBe("Mobile меню");
    expect(groups[0].module.map((m) => [m.key, m.label])).toEqual([
      ["produkte", "Товары"],
      ["bestellungen", "Продажи сейчас"],
    ]);
  });

  it("hält Module ohne native Telegram-Seite in der Mini-App", () => {
    const groups = resolveTelegramAdminMenu(["bestellungen", "rechnungen", "einstellungen"], null);
    const flat = groups.flatMap((g) => g.module);

    expect(flat.find((m) => m.key === "bestellungen")).toMatchObject({
      href: "/tg/admin/orders",
      kind: "native",
    });
    expect(flat.find((m) => m.key === "rechnungen")).toMatchObject({
      href: null,
      kind: "unavailable",
    });
    expect(flat.find((m) => m.key === "einstellungen")).toMatchObject({
      href: "/tg/admin/profil",
      kind: "native",
    });

    expect(flat.every((item) => !item.href?.startsWith("/admin"))).toBe(true);
  });

  it("respektiert ausgeblendete Module", () => {
    const groups = resolveTelegramAdminMenu(["bestellungen", "produkte"], null, ["produkte"]);

    expect(groups.flatMap((g) => g.module.map((m) => m.key))).toEqual(["bestellungen"]);
  });
});
