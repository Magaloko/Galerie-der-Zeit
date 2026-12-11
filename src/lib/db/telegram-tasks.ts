import type { PoolClient } from 'pg';
import { query, withTransaction } from './index';
import type { Task, TaskStatus, TaskPrioritaet } from '@/types/crm';

export interface TelegramTask extends Task {
  erstellt_von_name: string | null;
  preview_id: string | null;
  preview_title: string | null;
  produkt_id: string | null;
  product_name: string | null;
}

// Caller must authenticate with requireVipAdmin; this is the existing CRM queue.
export async function listTelegramTasks(view: 'open' | 'mine' | 'unassigned' | 'completed' = 'open', adminId?: string): Promise<TelegramTask[]> {
  const condition = view === 'completed' ? "t.status IN ('erledigt', 'abgebrochen')" : "t.status IN ('offen', 'in_arbeit')";
  return (await query<TelegramTask>(`SELECT t.*,
    COALESCE(NULLIF(trim(concat_ws(' ', c.vorname, c.nachname)), ''), c.email) AS customer_name,
    b.name AS zugewiesen_an_name, creator.name AS erstellt_von_name, v.id AS preview_id, v.title AS preview_title,
    p.id AS produkt_id, p.name AS product_name
    FROM sebo.tasks t
    LEFT JOIN sebo.customers c ON c.id = t.customer_id
    LEFT JOIN sebo.benutzer b ON b.id = t.zugewiesen_an
    LEFT JOIN sebo.benutzer creator ON creator.id = t.erstellt_von
    LEFT JOIN sebo.vip_interests i ON i.id = t.vip_interest_id
    LEFT JOIN sebo.vip_previews v ON v.id = i.preview_id
    LEFT JOIN sebo.produkte p ON p.id = v.produkt_id
    WHERE ${condition}
      AND ($1::text <> 'mine' OR t.zugewiesen_an = $2::uuid)
      AND ($1::text <> 'unassigned' OR t.zugewiesen_an IS NULL)
      AND (t.vip_interest_id IS NULL OR i.withdrawn_at IS NULL)
    ORDER BY CASE WHEN $1::text = 'completed' THEN t.aktualisiert_am END DESC,
      t.faellig_am NULLS LAST,
      CASE t.prioritaet WHEN 'dringend' THEN 0 WHEN 'hoch' THEN 1 ELSE 2 END,
      t.erstellt_am, t.id LIMIT 200`, [view, adminId ?? null])).rows;
}

export async function updateTelegramTask(adminId: string, input: {
  id: string; status: TaskStatus; note: string; claim: boolean;
}): Promise<{ preview_id: string | null }> {
  return withTransaction(async client => {
    // Match VIP withdrawal's lock order: interest first, then its task.
    const interest = await client.query<{ preview_id: string; withdrawn_at: Date | null }>(
      `SELECT i.preview_id, i.withdrawn_at FROM sebo.vip_interests i
       JOIN sebo.tasks t ON t.vip_interest_id = i.id WHERE t.id = $1 FOR UPDATE OF i`, [input.id]);
    if (interest.rows[0]?.withdrawn_at) throw new Error('Interest withdrawn');
    const saved = await client.query(`UPDATE sebo.tasks SET status = $3::varchar,
      beschreibung = $4, zugewiesen_an = CASE WHEN $5 THEN $1::uuid ELSE zugewiesen_an END,
      erledigt_am = CASE WHEN $3::varchar = 'erledigt' THEN now() ELSE NULL END
      WHERE id = $2 AND (NOT $5 OR zugewiesen_an IS NULL OR zugewiesen_an = $1::uuid)
      RETURNING id`, [adminId, input.id, input.status, input.note, input.claim]);
    if (!saved.rows[0]) throw new Error('Task missing or already assigned');
    return { preview_id: interest.rows[0]?.preview_id ?? null };
  });
}

/* ──────────────────────────────────────────────────────────────────────────
 * Bot-Erfassung und -Pflege (Admin-Chat)
 *
 * Gleiche Tabelle wie die CRM-Liste oben, nur schlankere Zeilen: im Chat
 * braucht es keine Kunden-/Produkt-Joins, dafür eine Zählung für „…и ещё N".
 * VIP-Aufgaben behalten die Sperre bei zurückgezogenem Interesse.
 * ────────────────────────────────────────────────────────────────────────── */

export interface BotTaskRow {
  id: string;
  titel: string;
  beschreibung: string | null;
  status: TaskStatus;
  prioritaet: TaskPrioritaet;
  faellig_am: string | null;
  zugewiesen_an: string | null;
  zugewiesen_an_name: string | null;
  quelle: string;
  erstellt_am: string;
  erledigt_am: string | null;
}

const BOT_TASK_SELECT = `SELECT
  t.id, t.titel, t.beschreibung, t.status, t.prioritaet, t.faellig_am,
  t.zugewiesen_an, b.name AS zugewiesen_an_name, t.quelle, t.erstellt_am, t.erledigt_am
  FROM sebo.tasks t
  LEFT JOIN sebo.benutzer b ON b.id = t.zugewiesen_an`;

const OPEN_TASK_ORDER = `
  ORDER BY t.faellig_am NULLS LAST,
    CASE t.prioritaet WHEN 'dringend' THEN 0 WHEN 'hoch' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,
    t.erstellt_am, t.id`;

const OPEN_TASK_WHERE = `
  WHERE t.status IN ('offen', 'in_arbeit')
    AND (t.vip_interest_id IS NULL OR EXISTS (
      SELECT 1 FROM sebo.vip_interests i WHERE i.id = t.vip_interest_id AND i.withdrawn_at IS NULL))`;

/** VIP-Schutz: Interesse zuerst sperren (gleiche Reihenfolge wie der Rückzug). */
async function lockActiveInterest(client: PoolClient, taskId: string): Promise<string | null> {
  const interest = await client.query<{ preview_id: string; withdrawn_at: Date | null }>(
    `SELECT i.preview_id, i.withdrawn_at FROM sebo.vip_interests i
     JOIN sebo.tasks t ON t.vip_interest_id = i.id WHERE t.id = $1 FOR UPDATE OF i`, [taskId]);
  if (interest.rows[0]?.withdrawn_at) throw new Error('Interest withdrawn');
  return interest.rows[0]?.preview_id ?? null;
}

export async function getBotTask(id: string): Promise<BotTaskRow | null> {
  return (await query<BotTaskRow>(`${BOT_TASK_SELECT} WHERE t.id = $1`, [id])).rows[0] ?? null;
}

/** Offene Aufgaben für die Bot-Liste plus Gesamtzahl für „…и ещё N". */
export async function listOpenBotTasks(limit = 8): Promise<{ tasks: BotTaskRow[]; total: number }> {
  const [rows, count] = await Promise.all([
    query<BotTaskRow>(`${BOT_TASK_SELECT} ${OPEN_TASK_WHERE} ${OPEN_TASK_ORDER} LIMIT $1`, [limit]),
    query<{ total: number }>(`SELECT COUNT(*)::int AS total FROM sebo.tasks t ${OPEN_TASK_WHERE}`),
  ]);
  return { tasks: rows.rows, total: count.rows[0]?.total ?? rows.rows.length };
}

/**
 * Statuswechsel aus dem Bot. `claim` übernimmt die Aufgabe nur, wenn sie frei
 * oder bereits die eigene ist — fremde Aufgaben bleiben unangetastet.
 */
export async function setBotTaskStatus(adminId: string, input: {
  id: string; status: TaskStatus; claim?: boolean;
}): Promise<{ task: BotTaskRow; preview_id: string | null }> {
  return withTransaction(async client => {
    const previewId = await lockActiveInterest(client, input.id);
    const claim = Boolean(input.claim);
    const saved = await client.query(
      `UPDATE sebo.tasks SET status = $3::varchar,
         zugewiesen_an = CASE WHEN $4 THEN $1::uuid ELSE zugewiesen_an END,
         erledigt_am = CASE WHEN $3::varchar = 'erledigt' THEN now() ELSE NULL END
       WHERE id = $2 AND (NOT $4 OR zugewiesen_an IS NULL OR zugewiesen_an = $1::uuid)
       RETURNING id`, [adminId, input.id, input.status, claim]);
    if (!saved.rows[0]) throw new Error('Task missing or already assigned');
    const row = await client.query<BotTaskRow>(`${BOT_TASK_SELECT} WHERE t.id = $1`, [input.id]);
    if (!row.rows[0]) throw new Error('Task missing after update');
    return { task: row.rows[0], preview_id: previewId };
  });
}

/** Priorität weiterschalten: низкий → нормальный → высокий → срочно → нормальный. */
export async function cycleBotTaskPriority(id: string): Promise<BotTaskRow> {
  const updated = await query<{ id: string }>(
    `UPDATE sebo.tasks SET prioritaet = CASE prioritaet
       WHEN 'niedrig' THEN 'normal' WHEN 'normal' THEN 'hoch'
       WHEN 'hoch' THEN 'dringend' ELSE 'normal' END
     WHERE id = $1 RETURNING id`, [id]);
  if (!updated.rows[0]) throw new Error('Task missing');
  const task = await getBotTask(id);
  if (!task) throw new Error('Task missing');
  return task;
}
