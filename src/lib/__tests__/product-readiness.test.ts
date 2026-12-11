import { describe, expect, it } from "vitest";
import { calculateProductReadiness, type ProductReadinessInput } from "@/lib/product-readiness";

const baseProduct = (overrides: Partial<ProductReadinessInput> = {}): ProductReadinessInput => ({
  id: "11111111-1111-4111-8111-111111111111",
  name: "Серебряная брошь 1960-х",
  kategorie_id: 10,
  preis: 120_000,
  waehrung: "KZT",
  lagerbestand: 1,
  zustand: "gut",
  kurzbeschreibung: "Винтажная брошь в хорошем состоянии.",
  beschreibung: "",
  aktiv: false,
  b2c_mode: "hidden",
  verkauft: false,
  reserviert_bis: null,
  hauptbild_url: "/uploads/brooch-main.webp",
  bilder: [
    { url: "/uploads/brooch-main.webp" },
    { url: "/uploads/brooch-back.webp" },
    { url: "/uploads/brooch-detail.webp" },
  ],
  tax_exempt: false,
  einkaufspreis: 55_000,
  seo_titel: "Серебряная брошь 1960-х",
  seo_beschreibung: "Винтажная серебряная брошь 1960-х годов.",
  meta: {
    profit: {
      source: "private_purchase",
      acquisition_date: "2026-06-20",
      acquisition_cost: 5000,
      target_margin: 40,
      minimum_price: 90_000,
      pricing_rationale: "Сопоставимые броши продаются выше 100000 KZT.",
    },
  },
  ...overrides,
});

describe("calculateProductReadiness", () => {
  it("klassifiziert vollständige, noch nicht aktive Produkte als ready_for_review", () => {
    const readiness = calculateProductReadiness(baseProduct());

    expect(readiness.status).toBe("ready_for_review");
    expect(readiness.missing_required).toEqual([]);
    expect(readiness.missing_profit).toEqual([]);
    expect(readiness.critical).toEqual([]);
    expect(readiness.score).toBe(100);
  });

  it("behandelt positive Preise ohne Kategorie und Bild nicht als veröffentlichungsbereit", () => {
    const readiness = calculateProductReadiness(baseProduct({
      kategorie_id: null,
      hauptbild_url: null,
      bilder: [],
      preis: 25_000,
    }));

    expect(readiness.status).toBe("draft");
    expect(readiness.missing_required).toContain("kategorie_id");
    expect(readiness.missing_required).toContain("bild");
  });

  it("erklärt den Score über Daten-, Medien-, Pricing- und SEO-Komponenten", () => {
    const readiness = calculateProductReadiness(baseProduct({
      kurzbeschreibung: "",
      beschreibung: "",
      seo_titel: null,
      seo_beschreibung: null,
      bilder: [{ url: "/uploads/only-one.webp" }],
      hauptbild_url: null,
    }));

    expect(readiness.components).toEqual({
      data: 80,
      media: 45,
      pricing: 100,
      seo: 0,
    });
    expect(readiness.missing_required).toContain("beschreibung");
    expect(readiness.score).toBeLessThan(100);
  });

  it("wertet Legacy-Hauptbilder als Bild, aber nicht als volle Galerie-Tiefe", () => {
    const readiness = calculateProductReadiness(baseProduct({
      hauptbild_url: "/legacy/main.jpg",
      bilder: [],
    }));

    expect(readiness.missing_required).not.toContain("bild");
    expect(readiness.components.media).toBe(45);
  });

  it("markiert negative Marge als kritisch", () => {
    const readiness = calculateProductReadiness(baseProduct({
      preis: 50_000,
      einkaufspreis: 75_000,
    }));

    expect(readiness.critical).toContain("negative_margin");
  });

  it("setzt veröffentlichte, reservierte und verkaufte Status deterministisch", () => {
    const now = new Date("2026-06-24T12:00:00.000Z");

    expect(calculateProductReadiness(baseProduct({
      aktiv: true,
      b2c_mode: "visible",
    }), { now }).status).toBe("published");

    expect(calculateProductReadiness(baseProduct({
      aktiv: true,
      b2c_mode: "visible",
      reserviert_bis: "2026-06-25T12:00:00.000Z",
    }), { now }).status).toBe("reserved");

    expect(calculateProductReadiness(baseProduct({
      verkauft: true,
      reserviert_bis: "2026-06-25T12:00:00.000Z",
    }), { now }).status).toBe("sold");
  });
});
