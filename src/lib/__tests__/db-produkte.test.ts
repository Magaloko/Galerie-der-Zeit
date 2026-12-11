import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from "./test-db";
import { __setPoolForTesting } from "../db";
import { produktAktualisieren, produktErstellen } from "../db/produkte";
import { preisRange, startseitenProdukte } from "../db/produkte-public";
import type { ProduktCreateInput } from "../utils/validierung";

/**
 * Helper: füllt fehlende Defaults aus ProduktCreateInput.
 *
 * In Production geht der Input immer durch ProduktCreateSchema.parse(),
 * was Zod-Defaults anwendet (zustand='gut', lagerbestand=1, etc.). Im
 * direkten produktErstellen-Call müssen wir die hier manuell setzen,
 * sonst meckert TS weil das inferred Type alle Felder als required hat.
 */
function makeInput(partial: Partial<ProduktCreateInput> & { name: string; preis: number }): ProduktCreateInput {
  return {
    waehrung:     "KZT",
    zustand:      "gut",
    lagerbestand: 1,
    featured:     false,
    verkauft:     false,
    aktiv:        true,
    b2c_mode:     "visible",
    ...partial,
  };
}

/**
 * DB-Layer-Tests für src/lib/db/produkte.ts.
 *
 * Fokus: produktErstellen() — speziell die Slug-Collision-Logik und
 * den auto-generierten artikel_code.
 *
 * Skipped wenn TEST_DATABASE_URL nicht gesetzt ist.
 */

describe.skipIf(!testDbAvailable())("db/produkte (Integration)", () => {
  beforeAll(async () => {
    await setupTestSchema();
    __setPoolForTesting(getTestPool());
  });

  afterAll(async () => {
    __setPoolForTesting(null);
    await teardownTestDb();
  });

  // ── Vor jedem Test: leeren Produkte/Bilder, NICHT Kategorien wegen FK ──
  beforeEach(async () => {
    const p = getTestPool()!;
    await p.query(`TRUNCATE sebo.produktbilder, sebo.produkte RESTART IDENTITY CASCADE`);
  });

  it("calculates the public price range without including hidden drafts", async () => {
    const visible = await produktErstellen(makeInput({ name: "Visible price", preis: 125.5 }));
    await produktErstellen(makeInput({ name: "Hidden price", preis: 9999, b2c_mode: "hidden" }));
    await getTestPool()!.query("UPDATE sebo.produkte SET veroeffentlicht_am = NOW() WHERE id = $1", [visible.id]);
    await expect(preisRange()).resolves.toEqual({ min: 125.5, max: 125.5 });
  });
  describe("startseitenProdukte", () => {
    async function piece(name: string, changes: Record<string, unknown> = {}) {
      const p = await produktErstellen(makeInput({ name, preis: 100, hauptbild_url: "/uploads/piece.jpg" }));
      const values = { veroeffentlicht_am: "2026-01-01T00:00:00Z", ...changes };
      const keys = Object.keys(values);
      await getTestPool()!.query(`UPDATE sebo.produkte SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(", ")} WHERE id = $1`, [p.id, ...Object.values(values)]);
      return p;
    }

    it("fills four places with featured pieces first and newest available stock next", async () => {
      await piece("Older fallback");
      await piece("Newest fallback", { veroeffentlicht_am: "2026-03-01T00:00:00Z" });
      await piece("Preferred", { featured: true });
      await piece("Middle fallback", { veroeffentlicht_am: "2026-02-01T00:00:00Z" });
      await piece("Too old", { veroeffentlicht_am: "2025-01-01T00:00:00Z" });
      expect((await startseitenProdukte()).map(p => p.name)).toEqual(["Preferred", "Newest fallback", "Middle fallback", "Older fallback"]);
    });

    it("excludes unavailable, private, teaser, unpublished and unphotographed pieces", async () => {
      await piece("Sold", { verkauft: true });
      await piece("No stock", { lagerbestand: 0 });
      await piece("Inactive", { aktiv: false });
      await piece("Hidden", { b2c_mode: "hidden" });
      await piece("Teaser", { b2c_mode: "teaser" });
      await piece("Draft", { veroeffentlicht_am: null });
      await piece("Reserved", { reserviert_bis: "2099-01-01T00:00:00Z" });
      await piece("No photo", { hauptbild_url: null });
      await piece("Blank photo", { hauptbild_url: "   " });
      await piece("Available", { reserviert_bis: "2000-01-01T00:00:00Z" });
      expect((await startseitenProdukte()).map(p => p.name)).toEqual(["Available"]);
    });

    it("resolves gallery photos when the legacy image is blank and returns empty for no stock", async () => {
      expect(await startseitenProdukte()).toEqual([]);
      const p = await piece("Gallery photo", { hauptbild_url: " " });
      await getTestPool()!.query("INSERT INTO sebo.produktbilder (produkt_id, url, url_medium, ist_hauptbild) VALUES ($1, '/uploads/full.jpg', '/uploads/medium.webp', true)", [p.id]);
      const result = await startseitenProdukte();
      expect(result.map(p => p.name)).toEqual(["Gallery photo"]);
      expect(result[0].hauptbild_url).toBe("/uploads/medium.webp");
      expect(result[0]).not.toHaveProperty("reserviert_von");
      expect(result[0]).not.toHaveProperty("einkaufspreis");
    });

    it("uses a supported gallery photo instead of an unusable legacy URL", async () => {
      const p = await piece("Valid gallery", { hauptbild_url: "old.jpg" });
      await piece("Blocked host", { hauptbild_url: "https://example.com/photo.jpg" });
      await piece("Local query", { hauptbild_url: "/uploads/photo.jpg?private=1" });
      await getTestPool()!.query("INSERT INTO sebo.produktbilder (produkt_id, url, ist_hauptbild) VALUES ($1, '/uploads/usable.jpg', true)", [p.id]);
      const result = await startseitenProdukte();
      expect(result.map(p => p.name)).toEqual(["Valid gallery"]);
      expect(result[0].hauptbild_url).toBe("/uploads/usable.jpg");
    });

    it("reads visibility freshly when a product is hidden between home requests", async () => {
      const p = await piece("Hide immediately");
      expect((await startseitenProdukte()).map(p => p.name)).toEqual(["Hide immediately"]);
      await getTestPool()!.query("UPDATE sebo.produkte SET b2c_mode = 'hidden' WHERE id = $1", [p.id]);
      expect(await startseitenProdukte()).toEqual([]);
    });
  });

  describe("produktErstellen", () => {
    it("erstellt Produkt mit minimal-input", async () => {
      const r = await produktErstellen(makeInput({
        name:  "Test-Stuhl",
        preis: 1500,
      }));
      expect(r.id).toBeTruthy();
      expect(r.name).toBe("Test-Stuhl");
      expect(r.slug).toBe("test-stuhl");
      expect(r.zustand).toBe("gut");           // Default
      expect(r.lagerbestand).toBe(1);          // Default
      expect(r.waehrung).toBe("KZT");          // Default
      expect(r.aktiv).toBe(true);
    });

    it("erstellt zwei Produkte mit GLEICHEM Namen — Slug-Collision wird durch unique-Suffix aufgelöst", async () => {
      const a = await produktErstellen(makeInput({ name: "Wiener Stuhl", preis: 100 }));
      const b = await produktErstellen(makeInput({ name: "Wiener Stuhl", preis: 200 }));
      expect(a.slug).toBe("wiener-stuhl");
      expect(b.slug).not.toBe(a.slug);
      // uniqueSlug-Format: base-XXXX
      expect(b.slug).toMatch(/^wiener-stuhl-[a-z0-9]{4}$/);
    });

    it("transliteriert russischen Namen in den Slug", async () => {
      const r = await produktErstellen(makeInput({ name: "Жемчуг Акойя", preis: 500_000 }));
      expect(r.slug).toBe("zhemchug-akoyya");
    });

    it("auto-generiert artikel_code wenn nicht angegeben", async () => {
      const a = await produktErstellen(makeInput({ name: "Produkt A", preis: 100 }));
      const b = await produktErstellen(makeInput({ name: "Produkt B", preis: 200 }));
      expect(a.artikel_code).toBeTruthy();
      expect(b.artikel_code).toBeTruthy();
      expect(a.artikel_code).not.toBe(b.artikel_code);
      // Format aus 022_artikel_code_seq.sql — meist "V-0001" o.ä.
      expect(a.artikel_code).toMatch(/^[A-Z]+-?\d+/);
    });

    it("nutzt explizit gesetzten artikel_code", async () => {
      const r = await produktErstellen(makeInput({
        name:         "Custom-Code-Produkt",
        preis:        100,
        artikel_code: "CUSTOM-42",
      }));
      expect(r.artikel_code).toBe("CUSTOM-42");
    });

    it("speichert i18n-Felder als JSONB", async () => {
      const r = await produktErstellen(makeInput({
        name:        "Multi-Lang",
        preis:       100,
        name_i18n:   { ru: "Многоязычный", en: "Multi-Lang", de: "Mehrsprachig" },
        beschreibung_i18n: { ru: "Описание", en: "Description", de: "Beschreibung" },
      }));
      expect(r.name_i18n).toEqual({ ru: "Многоязычный", en: "Multi-Lang", de: "Mehrsprachig" });
      expect(r.beschreibung_i18n.ru).toBe("Описание");
    });

    it("speichert tags-Array korrekt (Postgres ARRAY)", async () => {
      const r = await produktErstellen(makeInput({
        name:  "Tagged",
        preis: 100,
        tags:  ["vintage", "möbel", "1960er"],
      }));
      expect(r.tags).toEqual(["vintage", "möbel", "1960er"]);
    });

    it("speichert abmessungen als JSONB", async () => {
      const r = await produktErstellen(makeInput({
        name:        "Mit Maßen",
        preis:       100,
        abmessungen: { breite: 90, hoehe: 75, tiefe: 50, gewicht: 12.5 },
      }));
      expect(r.abmessungen).toEqual({ breite: 90, hoehe: 75, tiefe: 50, gewicht: 12.5 });
    });

    it("setzt veroeffentlicht_am beim Erstellen", async () => {
      const r = await produktErstellen(makeInput({ name: "Veröffentlicht", preis: 100 }));
      // r.veroeffentlicht_am sollte gesetzt sein (durch INSERT now() in produktErstellen)
      expect(r.id).toBeTruthy();
      // Dann via DB-Lookup verifizieren
      const dbR = await getTestPool()!.query<{ veroeffentlicht_am: string | null }>(
        `SELECT veroeffentlicht_am FROM sebo.produkte WHERE id = $1`,
        [r.id],
      );
      expect(dbR.rows[0].veroeffentlicht_am).toBeTruthy();
    });

    it("rejected zu kurzen Namen (Zod-Schema, < 2 Zeichen)", async () => {
      // Schema-Validation passiert in der ACTION nicht in produktErstellen
      // selbst — der DB-Call würde Name="A" akzeptieren. Test prüft
      // tatsächliches DB-Verhalten:
      const r = await produktErstellen(makeInput({ name: "A", preis: 100 }));
      expect(r.name).toBe("A");
      // Slug auf "a" gekürzt
      expect(r.slug).toBe("a");
    });

    it("weist verkauft=true auch am zentralen Create-Helper ab", async () => {
      const unsafe = makeInput({ name: "Direkt verkauft", preis: 100 });
      (unsafe as { verkauft: boolean }).verkauft = true;
      await expect(produktErstellen(unsafe)).rejects.toThrow(/order|bestellung|legacy/i);
    });
  });

  describe("produktAktualisieren", () => {
    it("bewahrt ein historisches verkauft-Flag bei redaktionellen Updates", async () => {
      const created = await produktErstellen(makeInput({ name: "Historisch verkauft", preis: 100 }));
      await getTestPool()!.query(`UPDATE sebo.produkte SET verkauft = true WHERE id = $1`, [created.id]);

      const updated = await produktAktualisieren(created.id, { name: "Neuer Anzeigename" });

      expect(updated?.name).toBe("Neuer Anzeigename");
      expect(updated?.verkauft).toBe(true);
    });

    it("weist verkauft auch in ungeprüften Runtime-Payloads zentral ab", async () => {
      const created = await produktErstellen(makeInput({ name: "Runtime Bypass", preis: 100 }));
      const unsafe = { verkauft: false } as unknown as Parameters<typeof produktAktualisieren>[1];

      await expect(produktAktualisieren(created.id, unsafe)).rejects.toThrow(/order|bestellung|legacy/i);
    });
  });
});
