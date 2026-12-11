import { describe, expect, it } from 'vitest';
import { localEnvironment } from '../local-preview/environment.mjs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

describe('local preview isolation', () => {
  it('overrides real environment credentials without reading them into the child', () => {
    const env = localEnvironment(process.cwd(), { databaseUrl: 'local-db', authSecret: 'local-secret', botToken: 'local-bot' }, {
      PATH: 'keep', DATABASE_URL: 'production', STRIPE_SECRET_KEY: 'real', NEXT_PUBLIC_SITE_URL: 'https://production',
      SUPABASE_SERVICE_ROLE_KEY: 'real', NODE_OPTIONS: '--inspect',
    });
    expect(env.DATABASE_URL).toBe('local-db');
    expect(env.AUTH_SECRET).toBe('local-secret');
    expect(env.STRIPE_SECRET_KEY).toBe('');
    expect(env.SUPABASE_SERVICE_ROLE_KEY).toBe('');
    expect(env.NEXT_PUBLIC_SITE_URL).toBe('http://localhost:3010');
    expect(env.PATH).toBe('keep');
  });

  it('blocks external fetch, TCP and TLS before a connection is attempted', () => {
    const result = spawnSync(process.execPath, ['--require', resolve('scripts/local-preview/network-guard.cjs'), '--input-type=module', '-e', `
      import net from 'node:net';
      import tls from 'node:tls';
      import assert from 'node:assert/strict';
      assert.throws(() => net.connect({ host: 'example.com', port: 5432 }), /External/);
      assert.throws(() => tls.connect({ host: 'example.com', port: 443 }), /External/);
      await assert.rejects(fetch('https://example.com'), /External/);
      const server = net.createServer(socket => socket.end());
      await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
      const socket = net.connect({ host: '127.0.0.1', port: server.address().port });
      await new Promise((resolve, reject) => { socket.on('end', resolve); socket.on('error', reject); socket.resume(); });
      await new Promise(resolve => server.close(resolve));
    `], { encoding: 'utf8', timeout: 15000 });
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
  });
});
