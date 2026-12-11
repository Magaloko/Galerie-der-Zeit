import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { __setPoolForTesting } from "@/lib/db";
import { taskErstellen } from "@/lib/db/crm";
import {
  cycleBotTaskPriority,
  getBotTask,
  listOpenBotTasks,
  setBotTaskStatus,
} from "@/lib/db/telegram-tasks";
import { setupTestSchema, getTestPool, teardownTestDb, testDbAvailable } from "./test-db";

describe.skipIf(!testDbAvailable())("Bot task capture", () => {
  let admin: string;
  let other: string;
  const db = () => getTestPool()!;

  beforeAll(async () => {
    await setupTestSchema();
    __setPoolForTesting(db());
    const ids = await db().query(
      "INSERT INTO sebo.benutzer(email, passwort_hash, rolle) VALUES ($1,'test','admin'),($2,'test','admin') RETURNING id",
      [randomUUID() + "@test.invalid", randomUUID() + "@test.invalid"],
    );
    [admin, other] = ids.rows.map(row => row.id);
  }, 60000);

  afterAll(async () => { __setPoolForTesting(null); await teardownTestDb(); });

  it("stores a bot task with priority, due date and origin", async () => {
    const created = await taskErstellen({
      titel: "Проверить витрину", beschreibung: "Следующий шаг", prioritaet: "hoch",
      faellig_am: "2026-12-02T13:00:00.000Z", erstellt_von: admin,
      quelle: "telegram", telegram_chat_id: 4242,
    });
    const task = await getBotTask(created.id);
    expect(task).toMatchObject({ titel: "Проверить витрину", status: "offen", prioritaet: "hoch", quelle: "telegram" });
    expect(task?.faellig_am).not.toBeNull();

    const row = (await db().query(
      "SELECT erstellt_von, telegram_chat_id, quelle, status FROM sebo.tasks WHERE id=$1", [created.id],
    )).rows[0];
    expect(row).toMatchObject({ erstellt_von: admin, quelle: "telegram", status: "offen" });
    expect(Number(row.telegram_chat_id)).toBe(4242);
  });

  it("defaults the origin to crm so existing callers keep working", async () => {
    const created = await taskErstellen({ titel: "Из карточки клиента", erstellt_von: admin });
    expect((await getBotTask(created.id))?.quelle).toBe("crm");
  });

  it("orders open tasks by due date and priority and reports the total", async () => {
    const noDue = await taskErstellen({ titel: "Без срока", erstellt_von: admin, quelle: "telegram" });
    const urgent = await taskErstellen({
      titel: "Срочно сейчас", prioritaet: "dringend", faellig_am: "2026-12-02T13:00:00.000Z",
      erstellt_von: admin, quelle: "telegram",
    });
    const normal = await taskErstellen({
      titel: "Обычный срок", faellig_am: "2026-12-02T13:00:00.000Z", erstellt_von: admin, quelle: "telegram",
    });

    const { tasks, total } = await listOpenBotTasks(50);
    const ids = tasks.map(t => t.id);
    expect(total).toBeGreaterThanOrEqual(3);
    expect(ids.indexOf(urgent.id)).toBeLessThan(ids.indexOf(normal.id));
    expect(ids.indexOf(normal.id)).toBeLessThan(ids.indexOf(noDue.id));
  });

  it("closes a task and frees the queue slot", async () => {
    const task = await taskErstellen({ titel: "Закрыть меня", erstellt_von: admin, quelle: "telegram" });
    const result = await setBotTaskStatus(admin, { id: task.id, status: "erledigt" });
    expect(result.task.status).toBe("erledigt");
    expect((await db().query("SELECT erledigt_am FROM sebo.tasks WHERE id=$1", [task.id])).rows[0].erledigt_am).not.toBeNull();
    expect((await listOpenBotTasks(50)).tasks.map(t => t.id)).not.toContain(task.id);
  });

  it("claims a free task for the clicking admin and refuses to steal another one", async () => {
    const free = await taskErstellen({ titel: "Свободная", erstellt_von: admin, quelle: "telegram" });
    const started = await setBotTaskStatus(admin, { id: free.id, status: "in_arbeit", claim: true });
    expect(started.task).toMatchObject({ status: "in_arbeit", zugewiesen_an: admin });

    const foreign = await taskErstellen({ titel: "Чужая", erstellt_von: other, zugewiesen_an: other, quelle: "telegram" });
    await expect(setBotTaskStatus(admin, { id: foreign.id, status: "erledigt", claim: true }))
      .rejects.toThrow("Task missing or already assigned");
    // Statuswechsel ohne Übernahme bleibt für fremde Aufgaben erlaubt.
    const changed = await setBotTaskStatus(admin, { id: foreign.id, status: "in_arbeit" });
    expect(changed.task.status).toBe("in_arbeit");
    expect(changed.task.zugewiesen_an).toBe(other);
  });

  it("cycles the priority without touching the owner", async () => {
    const task = await taskErstellen({ titel: "Приоритет", prioritaet: "normal", erstellt_von: admin, quelle: "telegram" });
    expect((await cycleBotTaskPriority(task.id)).prioritaet).toBe("hoch");
    expect((await cycleBotTaskPriority(task.id)).prioritaet).toBe("dringend");
    expect((await cycleBotTaskPriority(task.id)).prioritaet).toBe("normal");
    expect(await getBotTask(randomUUID())).toBeNull();
  });

  it("keeps VIP tasks locked once the interest was withdrawn", async () => {
    const customer = (await db().query("INSERT INTO sebo.customers(email,vorname) VALUES ($1,'Анна') RETURNING id",
      [randomUUID() + "@test.invalid"])).rows[0].id;
    const product = (await db().query("INSERT INTO sebo.produkte(name,slug,preis) VALUES ('Ваза',$1,10) RETURNING id",
      [randomUUID()])).rows[0].id;
    const preview = (await db().query(
      "INSERT INTO sebo.vip_previews(source_url,source_platform,title,produkt_id,erstellt_von) VALUES ($1,'sonst','VIP Ваза',$2,$3) RETURNING id",
      ["https://example.test/" + randomUUID(), product, admin])).rows[0].id;
    const interest = (await db().query("INSERT INTO sebo.vip_interests(preview_id,customer_id) VALUES ($1,$2) RETURNING id",
      [preview, customer])).rows[0].id;
    // Der VIP-Flow legt die Aufgabe selbst an (unique je Interesse) — wiederverwenden.
    const existing = (await db().query("SELECT id FROM sebo.tasks WHERE vip_interest_id=$1", [interest])).rows[0]?.id;
    const taskId = existing ?? (await db().query(
      "INSERT INTO sebo.tasks(titel, vip_interest_id, quelle) VALUES ('VIP задача',$1,'telegram') RETURNING id", [interest])).rows[0].id;

    expect((await listOpenBotTasks(50)).tasks.map(t => t.id)).toContain(taskId);
    await db().query("UPDATE sebo.vip_interests SET withdrawn_at=now() WHERE id=$1", [interest]);
    await expect(setBotTaskStatus(admin, { id: taskId, status: "erledigt" })).rejects.toThrow("Interest withdrawn");
    expect((await listOpenBotTasks(50)).tasks.map(t => t.id)).not.toContain(taskId);
  });
});