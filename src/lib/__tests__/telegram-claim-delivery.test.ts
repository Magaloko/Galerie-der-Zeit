import { beforeEach, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const m = vi.hoisted(() => ({ claim: vi.fn(), send: vi.fn(), limit: vi.fn() }));
vi.mock('@/lib/telegram/webapp-auth', () => ({ loadBotTokenForAuth: async () => 'test', verifyInitData: () => ({ user: { id: 42, first_name: 'Test' } }) }));
vi.mock('@/lib/db/customer-telegram-claim', () => ({ claimInitiieren: m.claim }));
vi.mock('@/lib/email', () => ({ sendEmail: m.send, sendEmailStrict: m.send }));
vi.mock('@/lib/site-url', () => ({ getSiteUrl: () => 'https://example.test' }));
vi.mock('@/lib/utils/rate-limit', () => ({ rateLimitAsync: m.limit, getClientIp: () => '127.0.0.1', tooManyRequestsResponse: () => Response.json({ error: 'limit' }, { status: 429 }) }));
import { POST } from '@/app/api/telegram/claim-init/route';
const request = () => new NextRequest('https://example.test/api/telegram/claim-init', { method: 'POST', body: JSON.stringify({ initData: 'synthetic-init-data-for-test', email: 'test@example.test' }) });
beforeEach(() => {
  vi.clearAllMocks(); m.limit.mockResolvedValue({ erlaubt: true });
  m.claim.mockResolvedValue({ ok: true, token: 'test-token', emailMasked: 't***@example.test' });
  m.send.mockResolvedValue(undefined);
});
it('does not replace the already emailed token when target mailbox is throttled', async () => {
  m.limit.mockImplementation(async (key: string) => ({ erlaubt: !key.startsWith('tg-claim-mail:') }));
  expect((await POST(request())).status).toBe(429);
  expect(m.claim).not.toHaveBeenCalled(); expect(m.send).not.toHaveBeenCalled();
});
it('reports delivery failure rather than claiming that a confirmation email was sent', async () => {
  m.send.mockRejectedValue(new Error('provider unavailable'));
  expect((await POST(request())).status).toBe(503);
});
it('returns success only after the email provider accepted the message', async () => {
  expect((await POST(request())).status).toBe(200); expect(m.send).toHaveBeenCalledOnce();
});
