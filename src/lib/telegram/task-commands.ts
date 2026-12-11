import { editMessageText, sendMessage } from "./client";
import { getSiteUrl } from "@/lib/site-url";
import { taskErstellen } from "@/lib/db/crm";
import {
  cycleBotTaskPriority,
  getBotTask,
  listOpenBotTasks,
  setBotTaskStatus,
  type BotTaskRow,
} from "@/lib/db/telegram-tasks";
import { parseTaskCommand } from "./task-syntax";
import { taskActionNotice, taskCardView, taskListView } from "./task-messages";

/* ──────────────────────────────────────────────────────────────────────────
 * Aufgaben im Admin-Bot: anlegen, auflisten, per Button pflegen.
 *
 * Alle Einstiegspunkte setzen einen verknüpften Admin voraus (`benutzerId`).
 * Jede Aufgabe bleibt in genau einer Nachricht bedienbar — ohne Umweg über
 * die Mini-App. Die DB-Schicht liegt in @/lib/db/telegram-tasks, das Anlegen
 * nutzt die gemeinsame CRM-Funktion taskErstellen.
 * ────────────────────────────────────────────────────────────────────────── */

export interface TaskCommandCtx {
  botToken: string;
  chatId: number;
  messageThreadId?: number;
  benutzerId: string;
}

function threadOpts(ctx: { messageThreadId?: number }): { message_thread_id?: number } {
  return ctx.messageThreadId ? { message_thread_id: ctx.messageThreadId } : {};
}

/** `/task …` — Aufgabe erfassen, mit Hinweis statt Fehlermeldung bei Tippfehlern. */
export async function createTaskFromText(ctx: TaskCommandCtx, input: string): Promise<void> {
  const parsed = parseTaskCommand(input);
  if (!parsed.ok) {
    await sendMessage(ctx.botToken, ctx.chatId, parsed.error, {
      parse_mode: "HTML",
      ...threadOpts(ctx),
      disable_web_page_preview: true,
    }).catch(() => {});
    return;
  }

  try {
    const created = await taskErstellen({
      titel: parsed.draft.titel,
      beschreibung: parsed.draft.beschreibung ?? undefined,
      prioritaet: parsed.draft.prioritaet,
      faellig_am: parsed.draft.faelligAm?.toISOString(),
      erstellt_von: ctx.benutzerId,
      quelle: "telegram",
      telegram_chat_id: ctx.chatId,
    });
    const task = await getBotTask(created.id);
    if (!task) throw new Error("Task missing after insert");
    const view = taskCardView(task, getSiteUrl());
    await sendMessage(ctx.botToken, ctx.chatId, view.text, {
      parse_mode: "HTML",
      reply_markup: view.keyboard,
      ...threadOpts(ctx),
      disable_web_page_preview: true,
    }).catch(() => {});
  } catch (err) {
    console.error("[task-create]", err);
    await sendMessage(ctx.botToken, ctx.chatId, "Не удалось сохранить задачу. Попробуйте ещё раз.", threadOpts(ctx))
      .catch(() => {});
  }
}

/** `/tasks` — offene Aufgaben als eine Nachricht. */
export async function sendTaskList(ctx: Omit<TaskCommandCtx, "benutzerId">): Promise<void> {
  try {
    const { tasks, total } = await listOpenBotTasks();
    const view = taskListView(tasks, getSiteUrl(), total);
    await sendMessage(ctx.botToken, ctx.chatId, view.text, {
      parse_mode: "HTML",
      reply_markup: view.keyboard,
      ...threadOpts(ctx),
      disable_web_page_preview: true,
    }).catch(() => {});
  } catch (err) {
    console.error("[task-list]", err);
    await sendMessage(ctx.botToken, ctx.chatId, "Не удалось загрузить задачи. Попробуйте ещё раз.", threadOpts(ctx))
      .catch(() => {});
  }
}

export type TaskButtonAction = "done" | "start" | "priority";

const BUTTON_ACTIONS: Record<string, TaskButtonAction> = {
  d: "done",
  s: "start",
  p: "priority",
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Parst `tk:<aktion>:<uuid>` — null bei allem anderen. */
export function parseTaskCallback(data: string): { action: TaskButtonAction; taskId: string } | null {
  const match = /^tk:([dsp]):(.+)$/.exec(data ?? "");
  if (!match) return null;
  if (!UUID_RE.test(match[2])) return null;
  return { action: BUTTON_ACTIONS[match[1]], taskId: match[2] };
}

function failureText(err: unknown): string {
  const message = err instanceof Error ? err.message : "";
  if (message === "Task missing or already assigned") {
    return "Задача назначена другому сотруднику. Откройте приложение, чтобы передать её.";
  }
  if (message === "Interest withdrawn") {
    return "Запрос VIP отозван — задача больше не активна.";
  }
  return "Не удалось обновить задачу. Попробуйте ещё раз.";
}

/**
 * Button-Klick auf einer Aufgaben-Nachricht. Schreibt die Nachricht in die
 * aktuelle Aufgabenliste um, damit eine Aufgabe in einer Nachricht bleibt.
 */
export async function handleTaskCallback(options: {
  botToken: string;
  chatId: number;
  adminId: string;
  action: TaskButtonAction;
  taskId: string;
  messageThreadId?: number;
  messageId?: number;
}): Promise<void> {
  let updated: BotTaskRow | null = null;
  try {
    if (options.action === "priority") {
      updated = await cycleBotTaskPriority(options.taskId);
    } else {
      const result = await setBotTaskStatus(options.adminId, {
        id: options.taskId,
        status: options.action === "done" ? "erledigt" : "in_arbeit",
        claim: options.action === "start",
      });
      updated = result.task;
    }
  } catch (err) {
    console.error("[task-callback]", err);
    await sendMessage(options.botToken, options.chatId, failureText(err), threadOpts(options)).catch(() => {});
    return;
  }

  const notice = taskActionNotice(options.action, updated);
  const { tasks, total } = await listOpenBotTasks().catch(() => ({ tasks: [], total: 0 }));
  const view = taskListView(tasks, getSiteUrl(), total);
  const text = `${notice}\n\n${view.text}`.slice(0, 4000);

  if (options.messageId) {
    try {
      await editMessageText(options.botToken, options.chatId, options.messageId, text, {
        parse_mode: "HTML",
        reply_markup: view.keyboard,
        disable_web_page_preview: true,
      });
      return;
    } catch (err) {
      // Nachricht evtl. schon geändert oder zu alt — dann als neue Nachricht senden.
      console.error("[task-callback edit]", err);
    }
  }

  await sendMessage(options.botToken, options.chatId, text, {
    parse_mode: "HTML",
    reply_markup: view.keyboard,
    ...threadOpts(options),
    disable_web_page_preview: true,
  }).catch(() => {});
}