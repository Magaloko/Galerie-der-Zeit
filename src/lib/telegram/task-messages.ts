import type { InlineKeyboardMarkup } from "./client";
import type { TaskPrioritaet, TaskStatus } from "@/types/crm";

/* ──────────────────────────────────────────────────────────────────────────
 * Darstellung der Aufgaben im Admin-Bot.
 *
 * Eine Aufgabe = eine kompakte Nachricht. Die Liste bleibt auf eine Nachricht
 * beschränkt (mobile-first), jede Zeile hat ✓ (закрыть) und ▶ (в работу).
 *
 * callback_data-Konvention: "tk:<aktion>:<uuid>" — bleibt deutlich unter dem
 * 64-Byte-Limit von Telegram (5 + 36 = 41 Byte).
 * ────────────────────────────────────────────────────────────────────────── */

const LIST_LIMIT = 8;
const BUTTON_TITEL = 22;
const STATUS_LABEL: Record<TaskStatus, string> = {
  offen: "open",
  in_arbeit: "in progress",
  erledigt: "done",
  abgebrochen: "cancelled",
};
const PRIORITAET_LABEL: Record<TaskPrioritaet, string> = {
  niedrig: "low",
  normal: "normal",
  hoch: "high",
  dringend: "urgent",
};

export interface BotTask {
  id: string;
  titel: string;
  beschreibung: string | null;
  status: TaskStatus;
  prioritaet: TaskPrioritaet;
  faellig_am: string | Date | null;
  zugewiesen_an?: string | null;
  zugewiesen_an_name?: string | null;
  quelle?: string | null;
}

export const TASK_EMPTY_TEXT = "🗂 No open tasks.\n\nNew task: <code>/task Check showcase @tomorrow</code>";

export function escapeHtml(value: string): string {
  return value.replace(/[&<>]/g, c => (c === "&" ? "&amp;" : c === "<" ? "&lt;" : "&gt;"));
}

export function priorityMark(prioritaet: TaskPrioritaet): string {
  if (prioritaet === "dringend") return "⚡ ";
  if (prioritaet === "hoch") return "🔥 ";
  return "";
}

/** Due date in Vienna time, short: "02.12", or "02.12.2027" for another year. */
export function formatDue(value: string | Date | null, now: Date = new Date()): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Vienna", day: "2-digit", month: "2-digit", year: "numeric",
  });
  const parts = fmt.formatToParts(date);
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? "";
  const thisYear = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Vienna", year: "numeric" })
    .formatToParts(now).find(p => p.type === "year")?.value ?? "";
  const year = get("year");
  const base = `${get("day")}.${get("month")}`;
  return year === thisYear ? base : `${base}.${year}`;
}

function dueSuffix(task: BotTask): string {
  const due = formatDue(task.faellig_am);
  return due ? ` · 📅 ${due}` : "";
}

function assigneeSuffix(task: BotTask): string {
  const name = task.zugewiesen_an_name?.trim();
  return name ? ` · 👤 ${escapeHtml(name)}` : "";
}

function shortTitle(titel: string): string {
  const clean = titel.replace(/\s+/g, " ").trim();
  return clean.length > BUTTON_TITEL ? `${clean.slice(0, BUTTON_TITEL - 1)}…` : clean;
}

/** Einzelne Aufgabe direkt nach dem Anlegen oder nach einem Statuswechsel. */
export function taskCardView(task: BotTask, siteBase: string): { text: string; keyboard: InlineKeyboardMarkup } {
  const due = formatDue(task.faellig_am);
  const lines = [
    `🗂 <b>Task Created</b>`,
    ``,
    `${priorityMark(task.prioritaet)}<b>${escapeHtml(task.titel)}</b>`,
    `Priority: ${PRIORITAET_LABEL[task.prioritaet]}${due ? ` · due ${due}` : ""}${assigneeSuffix(task)}`,
  ];
  if (task.beschreibung?.trim()) {
    lines.push(``, `<i>${escapeHtml(task.beschreibung.trim().slice(0, 400))}</i>`);
  }
  lines.push(``, `Done: ✓ · start: ▶ · all tasks: /tasks`);

  return {
    text: lines.join("\n"),
    keyboard: { inline_keyboard: [
      [{ text: "✓ Done", callback_data: `tk:d:${task.id}` }, { text: "▶ Start", callback_data: `tk:s:${task.id}` }],
      [{ text: "🔥 Priority", callback_data: `tk:p:${task.id}` }, { text: "🗂 All Tasks", callback_data: "tasks" }],
      [{ text: "Tasks App", web_app: { url: `${siteBase}/tg/admin/tasks` } }],
    ] },
  };
}

/** Open tasks as a single message. */
export function taskListView(
  tasks: BotTask[],
  siteBase: string,
  total?: number,
): { text: string; keyboard: InlineKeyboardMarkup } {
  if (tasks.length === 0) {
    return {
      text: TASK_EMPTY_TEXT,
      keyboard: { inline_keyboard: [
        [{ text: "Tasks App", web_app: { url: `${siteBase}/tg/admin/tasks` } }],
      ] },
    };
  }

  const shown = tasks.slice(0, LIST_LIMIT);
  const count = total ?? tasks.length;
  const lines = [`🗂 <b>Tasks · ${count}</b>`, ``];
  shown.forEach((task, index) => {
    const status = task.status === "in_arbeit" ? " · <i>in progress</i>" : "";
    lines.push(`${index + 1}. ${priorityMark(task.prioritaet)}${escapeHtml(task.titel.slice(0, 80))}${dueSuffix(task)}${status}`);
  });
  if (count > shown.length) lines.push(`…and ${count - shown.length} more`);
  lines.push(``, `✓ complete · ▶ start`);

  const rows = shown.map((task, index) => [
    { text: `✓ ${index + 1}. ${shortTitle(task.titel)}`, callback_data: `tk:d:${task.id}` },
    { text: "▶", callback_data: `tk:s:${task.id}` },
  ]);

  return {
    text: lines.join("\n"),
    keyboard: { inline_keyboard: [
      ...rows,
      [{ text: "🔄 Refresh", callback_data: "tasks" }, { text: "Tasks App", web_app: { url: `${siteBase}/tg/admin/tasks` } }],
    ] },
  };
}

/** Short feedback after a button action. */
export function taskActionNotice(action: "done" | "start" | "priority", task: BotTask): string {
  if (action === "done") return `✓ Task completed: ${escapeHtml(task.titel.slice(0, 80))}`;
  if (action === "start") {
    const owner = task.zugewiesen_an_name?.trim();
    return `▶ In progress: ${escapeHtml(task.titel.slice(0, 80))}${owner ? ` · ${escapeHtml(owner)}` : ""}`;
  }
  return `🔥 Priority: ${PRIORITAET_LABEL[task.prioritaet]}`;
}

export { STATUS_LABEL, PRIORITAET_LABEL, LIST_LIMIT };