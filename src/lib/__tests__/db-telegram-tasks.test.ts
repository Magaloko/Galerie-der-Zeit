import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { __setPoolForTesting } from '@/lib/db';
import { listTelegramTasks, updateTelegramTask } from '@/lib/db/telegram-tasks';
import { taskErstellen } from '@/lib/db/crm';
import { setupTestSchema, getTestPool, teardownTestDb, testDbAvailable } from './test-db';
describe.skipIf(!testDbAvailable())('Telegram CRM tasks', () => {
  let admin: string; let other: string;
  const db = () => getTestPool()!;
  beforeAll(async () => {
    await setupTestSchema(); __setPoolForTesting(db());
    const ids = await db().query("INSERT INTO sebo.benutzer(email, passwort_hash, rolle) VALUES ($1,'test','admin'),($2,'test','admin') RETURNING id", [randomUUID()+'@test.invalid', randomUUID()+'@test.invalid']);
    [admin, other] = ids.rows.map(row => row.id);
  }, 60000);
  afterAll(async () => { __setPoolForTesting(null); await teardownTestDb(); });
  async function task(owner: string | null = null) {
    return (await db().query("INSERT INTO sebo.tasks(titel, zugewiesen_an) VALUES ('Позвонить', $1) RETURNING id", [owner])).rows[0].id;
  }
  it('claims an existing CRM task and records status and next step', async () => {
    const id = await task();
    await updateTelegramTask(admin, { id, status: 'in_arbeit', note: 'Завтра', claim: true });
    expect((await listTelegramTasks()).find(t => t.id === id)).toMatchObject({ status: 'in_arbeit', beschreibung: 'Завтра', zugewiesen_an: admin });
    await updateTelegramTask(admin, { id, status: 'erledigt', note: 'Готово', claim: false });
    expect((await listTelegramTasks()).find(t => t.id === id)).toBeUndefined();
    expect((await db().query('SELECT erledigt_am FROM sebo.tasks WHERE id=$1', [id])).rows[0].erledigt_am).not.toBeNull();
  });
  it('refuses to steal another owner and leaves the task unchanged', async () => {
    const id = await task(other);
    await expect(updateTelegramTask(admin, { id, status: 'erledigt', note: '', claim: true })).rejects.toThrow('Task missing or already assigned');
    expect((await db().query('SELECT status, zugewiesen_an FROM sebo.tasks WHERE id=$1', [id])).rows[0]).toMatchObject({ status: 'offen', zugewiesen_an: other });
  });
  it('does not report missing tasks as saved', async () => {
    await expect(updateTelegramTask(admin, { id: randomUUID(), status: 'offen', note: '', claim: false })).rejects.toThrow('Task missing or already assigned');
  });
  it('creates in the shared CRM and filters by owner, unassigned and completed state', async () => {
    const created = await taskErstellen({titel:'Новая задача',beschreibung:'Позвонить',erstellt_von:admin,zugewiesen_an:admin,prioritaet:'hoch',faellig_am:'2026-11-25T12:00:00+05:00'});
    const unassigned = await task();
    const someoneElse = await task(other);
    expect((await listTelegramTasks('mine', admin)).map(t=>t.id)).toContain(created.id);
    expect((await listTelegramTasks('mine', admin)).map(t=>t.id)).not.toContain(someoneElse);
    expect((await listTelegramTasks('unassigned', admin)).map(t=>t.id)).toContain(unassigned);
    expect((await listTelegramTasks('unassigned', admin)).map(t=>t.id)).not.toContain(created.id);
    await updateTelegramTask(admin,{id:created.id,status:'erledigt',note:'Готово',claim:false});
    expect((await listTelegramTasks()).map(t=>t.id)).not.toContain(created.id);
    expect((await listTelegramTasks('completed',admin)).map(t=>t.id)).toContain(created.id);
  });
  it('keeps VIP/customer/product context and refuses to reopen withdrawn interest', async () => {
    const customer = (await db().query("INSERT INTO sebo.customers(email,vorname) VALUES ($1,'Анна') RETURNING id", [randomUUID()+'@test.invalid'])).rows[0].id;
    const product = (await db().query("INSERT INTO sebo.produkte(name,slug,preis) VALUES ('Ваза',$1,10) RETURNING id", [randomUUID()])).rows[0].id;
    const preview = (await db().query("INSERT INTO sebo.vip_previews(source_url,source_platform,title,produkt_id,erstellt_von) VALUES ($1,'sonst','VIP Ваза',$2,$3) RETURNING id", ['https://example.test/'+randomUUID(), product, admin])).rows[0].id;
    const interest = (await db().query('INSERT INTO sebo.vip_interests(preview_id,customer_id) VALUES ($1,$2) RETURNING id', [preview, customer])).rows[0].id;
    const row = (await listTelegramTasks()).find(t => t.preview_id === preview)!;
    expect(row).toMatchObject({ customer_id: customer, customer_name: 'Анна', produkt_id: product, product_name: 'Ваза', preview_title: 'VIP Ваза' });
    await db().query('UPDATE sebo.vip_interests SET withdrawn_at=now() WHERE id=$1', [interest]);
    await expect(updateTelegramTask(admin, { id: row.id, status: 'offen', note: '', claim: false })).rejects.toThrow('Interest withdrawn');
    expect((await listTelegramTasks()).find(t => t.id === row.id)).toBeUndefined();
  });
});
