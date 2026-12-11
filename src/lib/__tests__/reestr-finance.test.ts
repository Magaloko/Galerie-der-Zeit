import { describe, it, expect } from "vitest";
import {
  calculateReestr,
  formatNativeRevenue,
  buildReestrCsv,
  matchesReestrPeriod,
  type ReestrProduktRaw,
} from "@/lib/reestr/finance";

function makeItem(overrides: Partial<ReestrProduktRaw>): ReestrProduktRaw {
  return {
    id: overrides.id ?? "00000000-0000-0000-0000-000000000001",
    name: overrides.name ?? "Товар",
    name_en: overrides.name_en ?? null,
    slug: overrides.slug ?? "tovar",
    artikel_code: overrides.artikel_code ?? null,
    kategorie_id: overrides.kategorie_id ?? 1,
    kategorie_name: overrides.kategorie_name ?? "Декор и текстиль",
    einkaufspreis: overrides.einkaufspreis ?? 0,
    preis: overrides.preis ?? 0,
    waehrung: overrides.waehrung ?? "KZT",
    lagerbestand: overrides.lagerbestand ?? 1,
    verkauft: overrides.verkauft ?? true,
    aktiv: overrides.aktiv ?? false,
    reserviert: overrides.reserviert ?? false,
    hauptbild_url: overrides.hauptbild_url ?? null,
    versandstandort: overrides.versandstandort ?? null,
    reestr_note: overrides.reestr_note ?? null,
    erstellt_am: overrides.erstellt_am ?? "2026-12-08T00:00:00Z",
  };
}

describe("calculateReestr (Excel-Formeln)", () => {
  const RATE = 502.74;

  it("berechnet KZT-Verkauf exakt wie Excel-Zeile 1 (Ваза ручной росписи)", () => {
    const res = calculateReestr(
      [
        makeItem({
          id: "1",
          name: "Ваза ручной росписи",
          name_en: "Hand-painted vase",
          kategorie_name: "Декор и текстиль",
          einkaufspreis: 20,
          preis: 37000,
          waehrung: "KZT",
          verkauft: true,
        }),
      ],
      RATE,
    );

    const row = res.rows[0];
    expect(row.purchaseEur).toBe(20);
    expect(row.purchaseKzt).toBeCloseTo(10054.8, 2);
    expect(row.saleEur).toBeCloseTo(73.59669014, 5);
    expect(row.saleKzt).toBe(37000);
    expect(row.profitEur).toBeCloseTo(53.59669014, 5);
    expect(row.profitKzt).toBeCloseTo(26945.2, 2);
    expect(row.margin).toBeCloseTo(0.72824865, 5);
    expect(row.roi).toBeCloseTo(2.6798345, 5);
    expect(row.profitPerEur).toBeCloseTo(2.6798345, 5);
    expect(row.profitShare).toBeCloseTo(1, 6);
  });

  it("berechnet EUR-Verkauf exakt wie Excel-Zeile 6 (Сахарница №1)", () => {
    const res = calculateReestr(
      [
        makeItem({
          id: "6",
          name: "Сахарница №1",
          kategorie_name: "Сервировка и серебро",
          einkaufspreis: 32,
          preis: 120,
          waehrung: "EUR",
          verkauft: true,
        }),
      ],
      RATE,
    );

    const row = res.rows[0];
    expect(row.purchaseEur).toBe(32);
    expect(row.purchaseKzt).toBeCloseTo(16087.68, 2);
    expect(row.saleEur).toBe(120);
    expect(row.saleKzt).toBeCloseTo(60328.8, 2);
    expect(row.profitEur).toBe(88);
    expect(row.profitKzt).toBeCloseTo(44241.12, 2);
    expect(row.margin).toBeCloseTo(0.7333333, 5);
    expect(row.roi).toBeCloseTo(2.75, 5);
  });

  it("behandelt 0 € Einkauf wie Excel-Zeile 30 (Статуя → ROI = Infinity, profitPerEur = null)", () => {
    const res = calculateReestr(
      [
        makeItem({
          id: "30",
          name: "Статуя",
          kategorie_name: "Декор и текстиль",
          einkaufspreis: 0,
          preis: 100,
          waehrung: "EUR",
          verkauft: true,
        }),
      ],
      RATE,
    );

    const row = res.rows[0];
    expect(row.profitEur).toBe(100);
    expect(row.margin).toBe(1);
    expect(row.roi).toBe(Number.POSITIVE_INFINITY);
    expect(row.profitPerEur).toBeNull();
  });

  it("aggregiert Kategorien, Gewinnanteile, Ranking und native Umsätze konsistent", () => {
    const res = calculateReestr(
      [
        makeItem({
          id: "a",
          name: "Браслет",
          kategorie_name: "Украшения",
          einkaufspreis: 180,
          preis: 174000,
          waehrung: "KZT",
        }),
        makeItem({
          id: "b",
          name: "Сахарница №1",
          kategorie_name: "Сервировка и серебро",
          einkaufspreis: 32,
          preis: 120,
          waehrung: "EUR",
        }),
      ],
      RATE,
    );

    expect(res.totals.count).toBe(2);
    expect(res.totals.purchaseEur).toBe(212);
    expect(res.totals.nativeRevenue.KZT).toBe(174000);
    expect(res.totals.nativeRevenue.EUR).toBe(120);
    expect(res.categories).toHaveLength(2);
    expect(res.categories[0].kategorie).toBe("Украшения"); // höherer Gewinn
    expect(res.categories[0].profitShare + res.categories[1].profitShare).toBeCloseTo(1, 6);
    expect(res.ranking[0].produkt.name).toBe("Браслет");
    expect(res.ranking[0].rank).toBe(1);
    expect(res.ranking[1].rank).toBe(2);

    const nativeText = formatNativeRevenue(res.totals.nativeRevenue);
    expect(nativeText).toContain("174");
    expect(nativeText).toContain("₸");
    expect(nativeText).toContain("120 €");
  });

  it("erzeugt gültiges UTF-8 BOM CSV mit Kurs-Header und ИТОГО-Zeile", () => {
    const res = calculateReestr(
      [
        makeItem({
          id: "1",
          name: "Поднос",
          name_en: "Tray",
          kategorie_name: "Сервировка и серебро",
          einkaufspreis: 15,
          preis: 32000,
          waehrung: "KZT",
        }),
      ],
      RATE,
    );
    const csv = buildReestrCsv(res);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("Актуальный курс (1 € = ₸),502.74");
    expect(csv).toContain("ИТОГО ПО ВСЕМ ПОЗИЦИЯМ (1)");
    expect(csv).toContain("Поднос");
    expect(csv).toContain("Tray");
  });

  it("filtert korrekt nach Zeitraum (7d / 30d / month / all)", () => {
    const now = new Date("2026-12-08T12:00:00Z");
    const recent = { erstellt_am: "2026-12-05T10:00:00Z", aktualisiert_am: "2026-12-05T10:00:00Z" };
    const lastMonth = { erstellt_am: "2026-11-20T10:00:00Z", aktualisiert_am: "2026-11-20T10:00:00Z" };
    const old = { erstellt_am: "2026-09-01T10:00:00Z", aktualisiert_am: "2026-09-01T10:00:00Z" };

    expect(matchesReestrPeriod(recent, "7d", now)).toBe(true);
    expect(matchesReestrPeriod(lastMonth, "7d", now)).toBe(false);
    expect(matchesReestrPeriod(lastMonth, "30d", now)).toBe(true);
    expect(matchesReestrPeriod(lastMonth, "month", now)).toBe(false);
    expect(matchesReestrPeriod(recent, "month", now)).toBe(true);
    expect(matchesReestrPeriod(old, "30d", now)).toBe(false);
    expect(matchesReestrPeriod(old, "all", now)).toBe(true);
  });
});
