import { describe, expect, it } from "vitest";
import { almatyDate, almatyDueInstant, parseTaskCommand, TASK_USAGE_TEXT } from "@/lib/telegram/task-syntax";

// 2026-12-01 09:00 Алматы (UTC+5) — Dienstag.
const NOW = new Date("2026-12-01T04:00:00.000Z");

function due(result: ReturnType<typeof parseTaskCommand>): string | null {
  if (!result.ok) throw new Error(`parse failed: ${result.error}`);
  return result.draft.faelligAm ? result.draft.faelligAm.toISOString() : null;
}

describe("task syntax", () => {
  it("creates a plain task with default priority and no due date", () => {
    const result = parseTaskCommand("Проверить витрину", NOW);
    expect(result).toEqual({
      ok: true,
      draft: { titel: "Проверить витрину", beschreibung: null, prioritaet: "normal", faelligAm: null },
    });
  });

  it("takes priority, due date and description out of the title", () => {
    const result = parseTaskCommand("Позвонить поставщику @завтра !срочно | уточнить наличие вазы", NOW);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.titel).toBe("Позвонить поставщику");
    expect(result.draft.prioritaet).toBe("dringend");
    expect(result.draft.beschreibung).toBe("уточнить наличие вазы");
    // 2026-12-02 18:00 Алматы = 13:00 UTC
    expect(result.draft.faelligAm?.toISOString()).toBe("2026-12-02T13:00:00.000Z");
  });

  it("resolves relative weekdays to the next occurrence in Almaty time", () => {
    // @ср = Mittwoch → 2026-12-02
    expect(due(parseTaskCommand("Встреча @ср", NOW))).toBe("2026-12-02T13:00:00.000Z");
    // @вт = heute (Dienstag) und noch vor Arbeitsschluss → heute
    expect(due(parseTaskCommand("Встреча @вт", NOW))).toBe("2026-12-01T13:00:00.000Z");
  });

  it("pushes today's weekday to next week after closing time", () => {
    const lateNow = new Date("2026-12-01T14:00:00.000Z"); // 19:00 Алматы
    expect(due(parseTaskCommand("Встреча @вт", lateNow))).toBe("2026-12-08T13:00:00.000Z");
    // @сегодня bleibt trotzdem heute
    expect(due(parseTaskCommand("Встреча @сегодня", lateNow))).toBe("2026-12-01T13:00:00.000Z");
  });

  it("accepts explicit dates and rolls past day/month into the next year", () => {
    expect(due(parseTaskCommand("Инвентаризация @2026-12-24", NOW))).toBe("2026-12-24T13:00:00.000Z");
    expect(due(parseTaskCommand("Инвентаризация @24.12", NOW))).toBe("2026-12-24T13:00:00.000Z");
    // 05.11 liegt hinter uns → nächstes Jahr
    expect(due(parseTaskCommand("Инвентаризация @05.11", NOW))).toBe("2027-11-05T13:00:00.000Z");
  });

  it("rejects impossible dates, unknown priorities and empty input", () => {
    expect(parseTaskCommand("", NOW)).toEqual({ ok: false, error: TASK_USAGE_TEXT });
    expect(parseTaskCommand("   | nur Beschreibung", NOW).ok).toBe(false);

    const badDate = parseTaskCommand("Товар @31.02", NOW);
    expect(badDate.ok).toBe(false);
    if (!badDate.ok) expect(badDate.error).toContain("Такой даты нет");

    const badPriority = parseTaskCommand("Товар !суперреально", NOW);
    expect(badPriority.ok).toBe(false);
    if (!badPriority.ok) expect(badPriority.error).toContain("Неизвестный приоритет");

    const twoDates = parseTaskCommand("Товар @сегодня @завтра", NOW);
    expect(twoDates.ok).toBe(false);
  });

  it("truncates oversized titles and keeps the description", () => {
    const result = parseTaskCommand(`${"я".repeat(260)} | короткая заметка`, NOW);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.titel).toHaveLength(200);
    expect(result.draft.beschreibung).toBe("короткая заметка");
  });

  it("keeps Almaty wall clock independent of the server timezone", () => {
    // 2026-12-01 20:30 UTC = 2026-12-02 01:30 Алматы
    const date = almatyDate(new Date("2026-12-01T20:30:00.000Z"));
    expect(date).toMatchObject({ year: 2026, month: 12, day: 2 });
    expect(almatyDueInstant(2026, 12, 2).toISOString()).toBe("2026-12-02T13:00:00.000Z");
  });
});