import { describe, expect, it } from "vitest";
import { formatDue, taskCardView, taskListView, type BotTask } from "@/lib/telegram/task-messages";
import { parseTaskCallback } from "@/lib/telegram/task-commands";

const UUID = "11111111-2222-3333-4444-555555555555";
const NOW = new Date("2026-12-01T04:00:00.000Z");

function task(overrides: Partial<BotTask> = {}): BotTask {
  return {
    id: UUID,
    titel: "Проверить витрину",
    beschreibung: null,
    status: "offen",
    prioritaet: "normal",
    faellig_am: null,
    zugewiesen_an: null,
    zugewiesen_an_name: null,
    ...overrides,
  };
}

describe("task messages", () => {
  it("keeps every button callback inside Telegram's 64-byte limit", () => {
    const card = taskCardView(task(), "https://galerie.example");
    const list = taskListView([task(), task({ id: "22222222-3333-4444-5555-666666666666", titel: "Купить вазу" })], "https://galerie.example");
    const callbacks = [...card.keyboard.inline_keyboard.flat(), ...list.keyboard.inline_keyboard.flat()]
      .flatMap(button => "callback_data" in button ? [button.callback_data] : []);
    expect(callbacks.length).toBeGreaterThan(0);
    for (const data of callbacks) expect(Buffer.byteLength(data, "utf8")).toBeLessThanOrEqual(64);
  });

  it("renders one compact card with due date and description", () => {
    const view = taskCardView(task({
      prioritaet: "hoch",
      faellig_am: "2026-12-02T13:00:00.000Z",
      beschreibung: "Проверить <цену>",
    }), "https://galerie.example");
    expect(view.text).toContain("Задача создана");
    expect(view.text).toContain("🔥");
    expect(view.text).toContain("срок до 02.12");
    // HTML wird escaped, Telegram-Parse-Modus bleibt heil
    expect(view.text).toContain("Проверить &lt;цену&gt;");
  });

  it("escapes task titles from user input", () => {
    expect(taskCardView(task({ titel: "<script>alert(1)</script>" }), "https://galerie.example").text)
      .toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it("lists open tasks with done and start buttons per row", () => {
    const view = taskListView([
      task({ id: UUID, titel: "Проверить витрину", faellig_am: "2026-12-02T13:00:00.000Z" }),
      task({ id: "22222222-3333-4444-5555-666666666666", titel: "Купить вазу", status: "in_arbeit" }),
    ], "https://galerie.example", 5);

    expect(view.text).toContain("Задачи · 5");
    expect(view.text).toContain("📅 02.12");
    expect(view.text).toContain("в работе");
    expect(view.text).toContain("…и ещё 3");
    expect(view.keyboard.inline_keyboard[0]).toEqual([
      { text: "✓ 1. Проверить витрину", callback_data: `tk:d:${UUID}` },
      { text: "▶", callback_data: `tk:s:${UUID}` },
    ]);
  });

  it("offers the create hint when nothing is open", () => {
    const view = taskListView([], "https://galerie.example", 0);
    expect(view.text).toContain("Открытых задач нет");
    expect(view.text).toContain("/task");
    expect(view.keyboard.inline_keyboard.flat()).toHaveLength(1);
  });

  it("formats due dates in Almaty time and drops the year when it is the current one", () => {
    expect(formatDue("2026-12-02T13:00:00.000Z", NOW)).toBe("02.12");
    expect(formatDue("2027-01-05T13:00:00.000Z", NOW)).toBe("05.01.2027");
    expect(formatDue(null)).toBeNull();
    expect(formatDue("kein Datum")).toBeNull();
  });

  it("parses only well-formed task callbacks", () => {
    expect(parseTaskCallback(`tk:d:${UUID}`)).toEqual({ action: "done", taskId: UUID });
    expect(parseTaskCallback(`tk:s:${UUID}`)).toEqual({ action: "start", taskId: UUID });
    expect(parseTaskCallback(`tk:p:${UUID}`)).toEqual({ action: "priority", taskId: UUID });
    expect(parseTaskCallback("tk:x:" + UUID)).toBeNull();
    expect(parseTaskCallback("tk:d:nicht-uuid")).toBeNull();
    expect(parseTaskCallback("delprod:" + UUID)).toBeNull();
  });
});