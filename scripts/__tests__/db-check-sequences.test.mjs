import { describe, expect, it, vi } from "vitest";

import { sequenceRowsLaden, sequenceValuesPruefen } from "../lib/db-check-sequences.mjs";

describe("DB-Check Sequence-Abfrage", () => {
  it("liefert die Rows der primaeren Abfrage unveraendert", async () => {
    const primaryQuery = vi.fn().mockResolvedValue({
      rows: [{ seqname: "sebo.orders_id_seq" }],
    });
    const fallbackQuery = vi.fn();

    const rows = await sequenceRowsLaden(primaryQuery, fallbackQuery);

    expect(rows).toEqual([{ seqname: "sebo.orders_id_seq" }]);
    expect(primaryQuery).toHaveBeenCalledOnce();
    expect(fallbackQuery).not.toHaveBeenCalled();
  });

  it("nutzt bei Fehler der primaeren Abfrage die Fallback-Rows", async () => {
    const primaryQuery = vi.fn().mockRejectedValue(new Error("function missing"));
    const fallbackQuery = vi.fn().mockResolvedValue({
      rows: [{ seqname: "sebo.produkte_id_seq" }],
    });

    const rows = await sequenceRowsLaden(primaryQuery, fallbackQuery);

    expect(rows).toEqual([{ seqname: "sebo.produkte_id_seq" }]);
    expect(fallbackQuery).toHaveBeenCalledOnce();
  });

  it("meldet eine nicht lesbare Sequenz als Fehler statt als gesund", async () => {
    const querySequence = vi.fn().mockRejectedValue(new Error("permission denied"));

    const result = await sequenceValuesPruefen(
      [{ seqname: "sebo.orders_id_seq" }],
      querySequence,
    );

    expect(result).toEqual({
      checked: 0,
      drifts: [],
      errors: [{
        seqname: "sebo.orders_id_seq",
        message: "permission denied",
      }],
    });
  });
});