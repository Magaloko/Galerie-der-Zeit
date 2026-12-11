import { expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
vi.mock('@/lib/telegram/webapp-auth', () => ({ loadBotTokenForAuth: vi.fn(), verifyInitData: vi.fn() }));
vi.mock('@/lib/telegram/role-resolver', () => ({ resolveTelegramIdentity: vi.fn() }));
vi.mock('@/lib/telegram/webapp-session', () => ({ setWebAppSessionCookieByRole: vi.fn(), clearWebAppSessionCookie: vi.fn() }));
import { POST } from '@/app/api/telegram/auth/route';
it.each([null, [], 42, { initData: 42 }, { initData: {} }, { initData: ' ' }])('rejects invalid auth bodies with a controlled 400: %j', async body => {
  const response = await POST(new NextRequest('https://example.test/api/telegram/auth', { method: 'POST', body: JSON.stringify(body) }));
  expect(response.status).toBe(400);
});
