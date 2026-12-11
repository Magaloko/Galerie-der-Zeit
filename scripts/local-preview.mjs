import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createServer as createTcpServer } from 'node:net';
import pg from 'pg';
import bcrypt from 'bcryptjs';
import { localEnvironment } from './local-preview/environment.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const directory = join(root, '.local-preview');
mkdirSync(directory, { recursive: true });
const configPath = join(directory, 'config.json');
const config = existsSync(configPath) ? JSON.parse(readFileSync(configPath, 'utf8')) : {
  password: randomBytes(24).toString('hex'),
  authSecret: randomBytes(32).toString('hex'),
  botToken: `000000:local-preview-${randomBytes(24).toString('hex')}`,
};
config.databaseUrl = `postgresql://postgres:${config.password}@127.0.0.1:55432/gdt_local_preview`;
writeFileSync(configPath, JSON.stringify(config, null, 2), { mode: 0o600 });
if (process.argv.includes('--stop')) {
  const response = await fetch('http://127.0.0.1:3011/stop', { method: 'POST', headers: { Authorization: `Bearer ${config.authSecret}` } });
  if (!response.ok) throw new Error('Could not stop local preview');
  console.log('Local app and PostgreSQL stopped. Demo data retained.');
  process.exit(0);
}
const environment = localEnvironment(root, config);
mkdirSync(environment.UPLOAD_DIR, { recursive: true });

const { default: EmbeddedPostgres } = await import('embedded-postgres');
const cluster = new EmbeddedPostgres({
  databaseDir: join(directory, 'postgres'),
  user: 'postgres', password: config.password, port: 55432,
  persistent: true, authMethod: 'scram-sha-256',
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  postgresFlags: ['-h', '127.0.0.1'],
  onLog: () => {}, onError: message => console.error(String(message)),
});
let child;
let controlServer;
let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  controlServer?.close();
  if (child && child.exitCode === null) {
    if (process.platform === 'win32') {
      const stop = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
      await once(stop, 'exit');
    } else {
      child.kill('SIGTERM');
      await once(child, 'exit');
    }
  }
  await cluster.stop();
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { void shutdown().then(() => { process.exitCode = 0; }); });

async function ensureDatabase(name) {
  const admin = cluster.getPgClient('postgres', '127.0.0.1');
  await admin.connect();
  try {
    if (!(await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [name])).rowCount) {
      await admin.query(`CREATE DATABASE ${name}`);
    }
  } finally { await admin.end(); }
}

async function migrateAndSeed() {
  const client = new pg.Client({ connectionString: config.databaseUrl });
  await client.connect();
  try {
    await client.query(readFileSync(join(root, 'sql', '000_schema_migrations.sql'), 'utf8'));
    const previous = new Map((await client.query('SELECT filename, sha256 FROM sebo.schema_migrations')).rows.map(r => [r.filename, r.sha256]));
    const files = readdirSync(join(root, 'sql')).filter(f => /^\d.*\.sql$/.test(f)).sort();
    for (const file of files) {
      const sql = readFileSync(join(root, 'sql', file), 'utf8');
      const hash = createHash('sha256').update(sql).digest('hex');
      if (previous.get(file) === hash) continue;
      if (previous.has(file)) throw new Error(`Local migration changed: ${file}. Use a new migration.`);
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('INSERT INTO sebo.schema_migrations (filename, sha256, dauer_ms) VALUES ($1, $2, 0) ON CONFLICT (filename) DO UPDATE SET sha256 = EXCLUDED.sha256', [file, hash]);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw new Error(`${file}: ${error.message}`, { cause: error });
      }
    }
    // Seed once: subsequent restarts preserve edits, uploads and local orders.
    const seeded = await client.query("SELECT 1 FROM sebo.affiliate_einstellungen WHERE schluessel = 'local_preview_seed'");
    if (seeded.rowCount) return;
    const passwordHash = await bcrypt.hash('LocalPreview123!', 10);
    await client.query('BEGIN');
    await client.query(`INSERT INTO sebo.benutzer (email, passwort_hash, name, rolle, telegram_chat_id)
      VALUES ('local-admin@example.test', $1, 'Local Admin', 'superadmin', 900000002)`, [passwordHash]);
    await client.query(`INSERT INTO sebo.customers (email, passwort_hash, vorname, nachname, telegram_chat_id, email_bestaetigt_am)
      VALUES ('local-customer@example.test', $1, 'Local', 'Customer', 900000001, now())`, [passwordHash]);
    await client.query(`INSERT INTO sebo.kanal_konten (kanal, account_id, username, access_token, aktiv)
      VALUES ('telegram', 'local-preview', 'local_preview_bot', $1, true)`, [config.botToken]);
    await client.query("UPDATE sebo.produkte SET aktiv = false");
    const category = (await client.query(`INSERT INTO sebo.kategorien (name, slug, aktiv) VALUES ('Local collection', 'local-collection', true) RETURNING id`)).rows[0].id;
    const products = [
      ['Porcelain vase', 'product-vase.jpg', 25000],
      ['Silver ring', 'product-ring.jpg', 18000],
      ['Vintage necklace', 'product-necklace.jpg', 32000],
      ['Candleholders', 'product-candleholders.jpg', 22000],
      ['Vintage brooch', 'product-brooch.jpg', 15500],
      ['Trinket box', 'product-trinketbox.jpg', 12000],
    ];
    for (const [index, [name, image, price]] of products.entries()) {
      const { rows } = await client.query(`INSERT INTO sebo.produkte
        (name, slug, beschreibung, kurzbeschreibung, preis, einkaufspreis, waehrung, kategorie_id, zustand, lagerbestand, aktiv, b2c_mode, featured, veroeffentlicht_am)
        VALUES ($1, $2, 'Synthetic local test item. No production data.', 'Local preview item', $3, $4, 'KZT', $5, 'sehr_gut', 1, true, 'visible', true, now()) RETURNING id`,
        [`Local ${name}`, `local-demo-${index + 1}`, price, price / 2, category]);
      await client.query(`INSERT INTO sebo.produktbilder (produkt_id, url, alt_text, ist_hauptbild) VALUES ($1, $2, $3, true)`, [rows[0].id, `/images/${image}`, name]);
    }
    await client.query("UPDATE sebo.feature_flags SET aktiviert = true WHERE schluessel IN ('kaufen_aktiv', 'wunschliste', 'kontaktformular')");
    await client.query("INSERT INTO sebo.affiliate_einstellungen (schluessel, wert) VALUES ('local_preview_seed', '1')");
    await client.query('COMMIT');
    console.log('Seeded six demo items, a customer and an administrator.');
  } finally { await client.end(); }
}

try {
  for (const port of [3010, 3011, 55432]) {
    await new Promise((resolve, reject) => {
      const probe = createTcpServer();
      probe.once('error', () => reject(new Error(`Local port ${port} is occupied. Stop dev:local before starting another preview or test run.`)));
      probe.listen(port, '127.0.0.1', () => probe.close(resolve));
    });
  }
  if (!existsSync(join(directory, 'postgres', 'PG_VERSION'))) await cluster.initialise();
  await cluster.start();
  await ensureDatabase('gdt_local_preview');
  await migrateAndSeed();
  controlServer = createServer((request, response) => {
    if (request.method !== 'POST' || request.url !== '/stop' || request.headers.authorization !== `Bearer ${config.authSecret}`) {
      response.writeHead(404).end();
      return;
    }
    void shutdown().then(() => { response.writeHead(200).end('stopped'); process.exitCode = 0; });
  });
  await new Promise((resolve, reject) => {
    controlServer.once('error', reject);
    controlServer.listen(3011, '127.0.0.1', resolve);
  });
  const testing = process.argv.includes('--test');
  if (testing) {
    await ensureDatabase('gdt_local_test');
    environment.NODE_ENV = 'test';
    environment.LOCAL_PREVIEW = '';
    environment.NEXTAUTH_URL = 'http://localhost:3000';
    environment.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
    environment.NEXT_PUBLIC_APP_URL = 'http://localhost:3000';
    environment.TEST_DATABASE_URL = config.databaseUrl.replace('/gdt_local_preview', '/gdt_local_test');
  }
  console.log(testing ? 'Running tests against the separate gdt_local_test database.' : [
    'Isolated preview: http://localhost:3010/tg',
    'Customer: http://localhost:3010/tg?local_role=customer',
    'Admin: http://localhost:3010/tg/admin?local_role=admin',
    'Guest: http://localhost:3010/tg?local_role=guest',
    'Dark theme: add &local_theme=dark',
    'External connections blocked. Data persists in .local-preview/. Stop with Ctrl+C.',
  ].join('\n'));
  child = spawn(process.execPath, testing
    ? [join(root, 'node_modules/vitest/vitest.mjs'), 'run', ...process.argv.slice(2).filter(arg => arg !== '--test')]
    : [join(root, 'node_modules/next/dist/bin/next'), 'dev', '--hostname', '127.0.0.1', '--port', '3010'],
  { cwd: root, env: environment, stdio: 'inherit', windowsHide: true });
  const [code] = await once(child, 'exit');
  await shutdown();
  process.exitCode = code ?? 1;
} catch (error) {
  console.error(error);
  await shutdown().catch(() => {});
  process.exitCode = 1;
}
