import { describe, it, expect, vi, beforeEach } from "vitest";

// query mocken bevor Import
vi.mock("../db/index", () => ({
  query: vi.fn(),
}));

import { query } from "../db/index";
import {
  aktiveHeros,
  alleHeros,
  heroAnlegen,
  heroAktualisieren,
  heroLoeschen,
  heroPositionenSetzen,
} from "../db/heros";

const MOCK_HERO = {
  id: 1, name: "Test Hero", aktiv: true, position: 0,
  hintergrund_url: "/images/hero-stack-1.jpg", hintergrund_poster: null,
  eyebrow: "Галерея", titel_oben: "Galerie", titel_unten: "der Zeit",
  untertitel: "История", cta1_text: "Каталог", cta1_href: "/katalog",
  cta2_text: null, cta2_href: null,
  erstellt_am: "2026-01-01T00:00:00Z", aktualisiert_am: "2026-01-01T00:00:00Z",
};

const mockQuery = vi.mocked(query);

beforeEach(() => { mockQuery.mockReset(); });

describe("aktiveHeros", () => {
  it("gibt aktive Heros zurück", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [MOCK_HERO], rowCount: 1 } as never);
    const r = await aktiveHeros();
    expect(r).toHaveLength(1);
    expect(r[0].aktiv).toBe(true);
    expect(mockQuery.mock.calls[0][0]).toContain("aktiv = true");
    expect(mockQuery.mock.calls[0][0]).toContain("ORDER BY position ASC");
  });
});

describe("alleHeros", () => {
  it("gibt alle Heros inkl. inaktiver zurück", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [MOCK_HERO, { ...MOCK_HERO, id: 2, aktiv: false }], rowCount: 2 } as never);
    const r = await alleHeros();
    expect(r).toHaveLength(2);
    // kein aktiv=true Filter im Query
    expect(mockQuery.mock.calls[0][0]).not.toContain("aktiv = true");
  });
});

describe("heroAnlegen", () => {
  it("legt Hero an und gibt ihn zurück", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [MOCK_HERO], rowCount: 1 } as never);
    const r = await heroAnlegen({ name: "Test Hero", hintergrund_url: "/images/hero-stack-1.jpg" });
    expect(r.id).toBe(1);
    expect(r.name).toBe("Test Hero");
    expect(mockQuery.mock.calls[0][0]).toContain("INSERT INTO sebo.heros");
  });
});

describe("heroAktualisieren", () => {
  it("aktualisiert angegebene Felder", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ ...MOCK_HERO, name: "Neuer Name" }], rowCount: 1 } as never);
    const r = await heroAktualisieren(1, { name: "Neuer Name" });
    expect(r.name).toBe("Neuer Name");
    expect(mockQuery.mock.calls[0][0]).toContain("UPDATE sebo.heros");
    expect(mockQuery.mock.calls[0][0]).toContain("name = $1");
  });

  it("wirft wenn Hero nicht existiert (rowCount=0)", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as never);
    await expect(heroAktualisieren(999, { name: "x" })).rejects.toThrow("999");
  });
});

describe("heroLoeschen", () => {
  it("ruft DELETE auf", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 } as never);
    await heroLoeschen(1);
    expect(mockQuery.mock.calls[0][0]).toContain("DELETE FROM sebo.heros");
    expect(mockQuery.mock.calls[0][1]).toEqual([1]);
  });
});

describe("heroPositionenSetzen", () => {
  it("setzt Positionen per Index", async () => {
    mockQuery.mockResolvedValue({ rows: [], rowCount: 1 } as never);
    await heroPositionenSetzen([10, 20, 30]);
    expect(mockQuery).toHaveBeenCalledTimes(3);
    // Erste Call: id=10, position=0
    expect(mockQuery.mock.calls[0][1]).toEqual([0, 10]);
    // Dritte Call: id=30, position=2
    expect(mockQuery.mock.calls[2][1]).toEqual([2, 30]);
  });
});
