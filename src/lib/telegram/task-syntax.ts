import type { TaskPrioritaet } from "@/types/crm";

/* ──────────────────────────────────────────────────────────────────────────
 * Aufgaben-Syntax für den Admin-Bot
 *
 *   /task Проверить витрину !высокий @завтра
 *   /task Позвонить поставщику | обсудить сроки поставки
 *
 * Regeln:
 *   * Text  → Titel (max. 200 Zeichen, Rest siehe „|")
 *   * "|"   → alles danach ist die Beschreibung / der nächste Schritt
 *   * "!x"  → приоритет: !низкий !нормальный !высокий !срочно
 *   * "@x"  → срок: @сегодня @завтра @послезавтра @пн…@вс @ДД.ММ @ГГГГ-ММ-ДД
 *
 * Alle Zeitangaben beziehen sich auf Алматы (UTC+5, keine Sommerzeit) und
 * enden um 18:00 Ortszeit — das ist das Arbeitsende der Galerie.
 * ────────────────────────────────────────────────────────────────────────── */

export const ALMATY_OFFSET_HOURS = 5;
export const DUE_HOUR_ALMATY = 18;
export const MAX_TITEL = 200;
export const MAX_BESCHREIBUNG = 2000;

export interface TaskDraft {
  titel: string;
  beschreibung: string | null;
  prioritaet: TaskPrioritaet;
  faelligAm: Date | null;
}

export type TaskParseResult = { ok: true; draft: TaskDraft } | { ok: false; error: string };

export const TASK_USAGE_TEXT =
  `Format: <code>/task Check showcase !high @tomorrow</code>\n\n` +
  `<b>Priority:</b> !low · !normal · !high · !urgent\n` +
  `<b>Due:</b> @today · @tomorrow · @24.12 · @2026-12-24\n` +
  `<b>Details:</b> after <code>|</code> — description and next step\n\n` +
  `Example: <code>/task Call jeweler | confirm hallmark check @tomorrow !high</code>`;

const PRIORITIES: Record<string, TaskPrioritaet> = {
  "низкий": "niedrig",
  "низкая": "niedrig",
  "low": "niedrig",
  "нормальный": "normal",
  "обычный": "normal",
  "normal": "normal",
  "высокий": "hoch",
  "высокая": "hoch",
  "hoch": "hoch",
  "срочно": "dringend",
  "срочный": "dringend",
  "dringend": "dringend",
};

const WEEKDAYS: Record<string, number> = {
  "вс": 0, "пн": 1, "вт": 2, "ср": 3, "чт": 4, "пт": 5, "сб": 6,
};

interface AlmatyDate {
  year: number;
  month: number; // 1-12
  day: number;
  weekday: number; // 0 = Sonntag
  minutes: number; // Minuten seit Mitternacht Ortszeit
}

/** Wanduhr-Datum in Алматы — unabhängig von der Server-Zeitzone. */
export function almatyDate(now: Date): AlmatyDate {
  const shifted = new Date(now.getTime() + ALMATY_OFFSET_HOURS * 3_600_000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    weekday: shifted.getUTCDay(),
    minutes: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
  };
}

/** 18:00 Алматы eines Kalendertags als echter Zeitpunkt. */
export function almatyDueInstant(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day, DUE_HOUR_ALMATY - ALMATY_OFFSET_HOURS, 0, 0, 0));
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function addDays(year: number, month: number, day: number, delta: number) {
  const d = new Date(Date.UTC(year, month - 1, day + delta));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

/** Lohnt sich der Termin heute noch? Nach Arbeitsschluss rutscht „@пн" eine Woche weiter. */
function isWorkdayOver(date: AlmatyDate): boolean {
  return date.minutes >= DUE_HOUR_ALMATY * 60;
}

function resolveDueDate(spec: string, now: Date): { ok: true; date: Date } | { ok: false; error: string } {
  const today = almatyDate(now);
  const key = spec.toLowerCase();

  if (key === "сегодня" || key === "today") {
    return { ok: true, date: almatyDueInstant(today.year, today.month, today.day) };
  }
  if (key === "завтра" || key === "завтра." || key === "tomorrow") {
    const t = addDays(today.year, today.month, today.day, 1);
    return { ok: true, date: almatyDueInstant(t.year, t.month, t.day) };
  }
  if (key === "послезавтра") {
    const t = addDays(today.year, today.month, today.day, 2);
    return { ok: true, date: almatyDueInstant(t.year, t.month, t.day) };
  }

  if (key in WEEKDAYS) {
    const target = WEEKDAYS[key];
    let delta = (target - today.weekday + 7) % 7;
    // Der genannte Wochentag heute, aber bereits nach Arbeitsschluss → nächste Woche.
    if (delta === 0 && isWorkdayOver(today)) delta = 7;
    const t = addDays(today.year, today.month, today.day, delta);
    return { ok: true, date: almatyDueInstant(t.year, t.month, t.day) };
  }

  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (iso) {
    const [year, month, day] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
    if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
      return { ok: false, error: `Такой даты нет: @${spec}` };
    }
    return { ok: true, date: almatyDueInstant(year, month, day) };
  }

  const short = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{2}|\d{4}))?$/.exec(key);
  if (short) {
    const day = Number(short[1]);
    const month = Number(short[2]);
    const rawYear = short[3];
    const year = rawYear
      ? Number(rawYear.length === 2 ? `20${rawYear}` : rawYear)
      : today.year;
    if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
      return { ok: false, error: `Такой даты нет: @${spec}` };
    }
    // Ohne Jahresangabe: vergangene Tage meinen das kommende Jahr.
    const candidate = almatyDueInstant(year, month, day);
    if (!rawYear) {
      const todayStart = almatyDueInstant(today.year, today.month, today.day);
      if (candidate.getTime() < todayStart.getTime()) {
        if (day > daysInMonth(year + 1, month)) {
          return { ok: false, error: `Такой даты нет: @${spec}` };
        }
        return { ok: true, date: almatyDueInstant(year + 1, month, day) };
      }
    }
    return { ok: true, date: candidate };
  }

  return {
    ok: false,
    error:
      `Не понял срок «${spec}».\n` +
      `Используйте @сегодня, @завтра, @послезавтра, @пн…@вс, @24.12 или @2026-12-24.`,
  };
}

/**
 * Zerlegt den Text hinter `/task` in eine Aufgabe.
 * Reine Funktion — keine DB, keine Netzwerkzugriffe, überall testbar.
 */
export function parseTaskCommand(input: string, now: Date = new Date()): TaskParseResult {
  const raw = (input ?? "").trim();
  if (!raw) return { ok: false, error: TASK_USAGE_TEXT };

  const [head, ...detailParts] = raw.split("|");
  const words = head.trim().split(/\s+/).filter(Boolean);

  let prioritaet: TaskPrioritaet = "normal";
  let faelligAm: Date | null = null;
  const titleWords: string[] = [];

  for (const word of words) {
    if (word.startsWith("!") && word.length > 1) {
      const mapped = PRIORITIES[word.slice(1).toLowerCase()];
      if (!mapped) {
        return {
          ok: false,
          error: `Неизвестный приоритет «${word}».\nДоступно: !низкий, !нормальный, !высокий, !срочно.`,
        };
      }
      prioritaet = mapped;
      continue;
    }
    if (word.startsWith("@") && word.length > 1) {
      const due = resolveDueDate(word.slice(1), now);
      if (!due.ok) return { ok: false, error: due.error };
      // Mehrere Termine sind widersprüchlich — lieber nachfragen als raten.
      if (faelligAm) return { ok: false, error: "Укажите только один срок." };
      faelligAm = due.date;
      continue;
    }
    titleWords.push(word);
  }

  const titel = titleWords.join(" ").slice(0, MAX_TITEL).trim();
  if (!titel) return { ok: false, error: TASK_USAGE_TEXT };

  const beschreibung = detailParts.join("|").trim().slice(0, MAX_BESCHREIBUNG) || null;
  return { ok: true, draft: { titel, beschreibung, prioritaet, faelligAm } };
}