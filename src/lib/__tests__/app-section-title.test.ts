import { describe, it, expect } from "vitest";
import { appSectionTitle } from "@/lib/app-section-title";

describe("appSectionTitle", () => {
  it("Home → Сегодня", () => expect(appSectionTitle("/app")).toBe("Сегодня"));
  it("Menü → Меню", () => expect(appSectionTitle("/app/menu")).toBe("Меню"));
  it("Modul-Wurzel → Label", () => expect(appSectionTitle("/app/bestellungen")).toBe("Заказы"));
  it("Modul-Detailseite → Modul-Label", () =>
    expect(appSectionTitle("/app/produkte/abc-123")).toBe("Товары"));
  it("längster Präfix gewinnt", () =>
    expect(appSectionTitle("/app/crm/pipeline")).toBe("Воронка"));
  it("unbekannt → Galerie", () => expect(appSectionTitle("/app/unbekannt")).toBe("Galerie"));
});
