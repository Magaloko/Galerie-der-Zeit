import { describe, it, expect, beforeEach, vi } from "vitest";

/**
 * Tests für die Operator-Modul-Schalter:
 *  - Default an (leere DB), DB-Zeile false deaktiviert,
 *  - geschützte Module (einstellungen/produkte/bestellungen) IMMER aktiv,
 *  - setModul lehnt geschützte Keys ab (no-op),
 *  - DB-Fehler ⇒ fail-open (alle an).
 * DB-Schicht (./index → query) gemockt.
 */
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("notFound"); },
}));

const queryMock = vi.fn();
vi.mock("../db/index", () => ({
  query: (...args: unknown[]) => queryMock(...args),
}));

import {
  getModulStatus,
  istModulAktiv,
  aktiveModulKeys,
  setModul,
  requireModul,
  __clearOperatorModulesCache,
} from "../db/operator-modules";

/** DB-Antwort für operator_module_flags bauen. */
function rows(list: { schluessel: string; aktiviert: boolean }[]) {
  return { rows: list };
}

beforeEach(() => {
  queryMock.mockReset();
  __clearOperatorModulesCache();
});

describe("getModulStatus / istModulAktiv", () => {
  it("leere DB ⇒ alle Module aktiv", async () => {
    queryMock.mockResolvedValue(rows([]));
    const status = await getModulStatus();
    expect(status["journal"]).toBe(true);
    expect(await istModulAktiv("journal")).toBe(true);
  });

  it("DB-Zeile aktiviert=false ⇒ Modul inaktiv", async () => {
    queryMock.mockResolvedValue(rows([{ schluessel: "journal", aktiviert: false }]));
    expect((await getModulStatus())["journal"]).toBe(false);
    expect(await istModulAktiv("journal")).toBe(false);
  });

  it("geschütztes Modul wird trotz DB-Zeile false als aktiv erzwungen", async () => {
    queryMock.mockResolvedValue(rows([{ schluessel: "produkte", aktiviert: false }]));
    expect((await getModulStatus())["produkte"]).toBe(true);
    expect(await istModulAktiv("produkte")).toBe(true);
  });

  it("DB-Fehler ⇒ fail-open (alle an)", async () => {
    queryMock.mockRejectedValue(new Error("db down"));
    const status = await getModulStatus();
    expect(status["journal"]).toBe(true);
    expect(status["produkte"]).toBe(true);
  });
});

describe("aktiveModulKeys", () => {
  it("schließt deaktivierte aus, behält geschützte", async () => {
    queryMock.mockResolvedValue(rows([
      { schluessel: "journal", aktiviert: false },
      { schluessel: "produkte", aktiviert: false },
    ]));
    const keys = await aktiveModulKeys();
    expect(keys).not.toContain("journal");
    expect(keys).toContain("produkte");
    expect(keys).toContain("einstellungen");
  });
});

describe("setModul (Schutz)", () => {
  it("geschützter Key ⇒ no-op, kein DB-Schreibzugriff", async () => {
    await setModul("produkte", false, "admin@x.kz");
    expect(queryMock).not.toHaveBeenCalled();
  });
});

describe("requireModul", () => {
  it("aktives Modul ⇒ kein notFound", async () => {
    queryMock.mockResolvedValue(rows([]));
    await expect(requireModul("journal")).resolves.toBeUndefined();
  });

  it("deaktiviertes Modul ⇒ notFound geworfen", async () => {
    queryMock.mockResolvedValue(rows([{ schluessel: "journal", aktiviert: false }]));
    await expect(requireModul("journal")).rejects.toThrow("notFound");
  });

  it("geschütztes Modul ⇒ nie notFound", async () => {
    queryMock.mockResolvedValue(rows([{ schluessel: "einstellungen", aktiviert: false }]));
    await expect(requireModul("einstellungen")).resolves.toBeUndefined();
  });
});
