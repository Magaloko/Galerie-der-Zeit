import { afterEach, describe, expect, it, vi } from 'vitest';
import { localPreviewEnabled, localTelegramScript } from '../local-preview';
import { verifyInitData } from '../telegram/webapp-auth';
import vm from 'node:vm';
import { buildCsp } from '../security/csp';

const env = {
  NODE_ENV: 'development', LOCAL_PREVIEW: '1',
  DATABASE_URL: 'postgresql://postgres:local@127.0.0.1:55432/gdt_local_preview',
  LOCAL_PREVIEW_BOT_TOKEN: '000000:local-preview-test',
} as NodeJS.ProcessEnv;

describe('isolated mini-app preview', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('keeps production CSP strict, even when the local option is supplied', () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect(buildCsp('nonce', { localPreview: true })).not.toContain('unsafe-eval');
    vi.stubEnv('NODE_ENV', 'development');
    const policy = buildCsp('nonce', { localPreview: true });
    expect(policy).toContain('unsafe-eval');
    expect(policy).not.toContain('https://');
  });
  it('is absent by default and refuses production or an external database', () => {
    expect(localPreviewEnabled({})).toBe(false);
    expect(() => localPreviewEnabled({ ...env, NODE_ENV: 'production' })).toThrow();
    expect(() => localPreviewEnabled({ ...env, DATABASE_URL: 'postgresql://user@remote.example/gdt_local_preview' })).toThrow();
    expect(() => localPreviewEnabled({ ...env, LOCAL_PREVIEW_BOT_TOKEN: 'real-token' })).toThrow();
  });

  it.each([['customer', 900000001], ['admin', 900000002], ['guest', 900000003]])('uses real signature validation for %s', (role, id) => {
    const window: { Telegram?: { WebApp: { initData: string } } } = {};
    const storage = new Map();
    vm.runInNewContext(localTelegramScript(env), {
      window, location: { hostname: 'localhost', search: `?local_role=${role}` }, URLSearchParams,
      sessionStorage: { getItem: (key: string) => storage.get(key), setItem: (key: string, value: string) => storage.set(key, value) },
      innerHeight: 800,
    });
    expect(verifyInitData(window.Telegram!.WebApp.initData, env.LOCAL_PREVIEW_BOT_TOKEN!)?.user.id).toBe(id);
    expect(verifyInitData(window.Telegram!.WebApp.initData, 'another-token')).toBeNull();
  });
});
