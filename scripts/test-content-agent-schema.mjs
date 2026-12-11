// Isolated throwaway PostgreSQL cluster, never uses DATABASE_URL.
import EmbeddedPostgres from 'embedded-postgres';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';

const probe = createServer();
await new Promise((resolve, reject) => { probe.once('error', reject); probe.listen(0, '127.0.0.1', resolve); });
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const password = randomBytes(16).toString('hex');
const dir = join(process.cwd(), '.local-preview', `content-schema-${randomBytes(6).toString('hex')}`);
const db = new EmbeddedPostgres({ databaseDir: dir, port, user: 'postgres', password, persistent: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C'], postgresFlags: ['-h', '127.0.0.1'], onLog: () => {}, onError: () => {} });
let started = false;
try {
  await db.initialise(); await db.start(); started = true;
  const client = db.getPgClient('postgres', '127.0.0.1'); await client.connect();
  try {
    await client.query('CREATE SCHEMA sebo');
    await client.query('CREATE TABLE sebo.benutzer (id uuid PRIMARY KEY)');
    await client.query(await readFile(new URL('../sql/132_content_agent_chat.sql', import.meta.url), 'utf8'));
    await client.query(await readFile(new URL('../sql/133_content_agent_jobs.sql', import.meta.url), 'utf8'));
    const admin = '00000000-0000-4000-8000-000000000001';
    await client.query('INSERT INTO sebo.benutzer(id) VALUES($1)', [admin]);
    await client.query("INSERT INTO sebo.content_agent_jobs(admin_id,telegram_message_id,topic) VALUES($1,1,'test')", [admin]);
    const result = await client.query('SELECT status FROM sebo.content_agent_jobs');
    if (result.rows[0].status !== 'queued') throw new Error('Invalid default state');
    console.log('Content agent schema: migrations applied and job inserted');
  } finally { await client.end(); }
} finally { if (started) await db.stop(); }
