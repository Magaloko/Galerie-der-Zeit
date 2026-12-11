import { createHmac } from 'node:crypto';
import { expect, it, vi } from 'vitest';
vi.mock('@/lib/db', () => ({ query: vi.fn() }));
import { verifyInitData } from '@/lib/telegram/webapp-auth';
const secret = 'synthetic-test-bot-token';
function signed(user: unknown, date = String(Math.floor(Date.now() / 1000))) {
  const params = new URLSearchParams({ auth_date: date, user: JSON.stringify(user) });
  const data = [...params].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('\n');
  params.set('hash', createHmac('sha256', createHmac('sha256', 'WebAppData').update(secret).digest()).update(data).digest('hex'));
  return params.toString();
}
it('accepts a genuine current identity and rejects tampering, expiry and future dates', () => {
  const data = signed({ id: 42, first_name: 'Test' });
  expect(verifyInitData(data, secret)?.user.id).toBe(42);
  expect(verifyInitData(data.replace('42', '43'), secret)).toBeNull();
  expect(verifyInitData(signed({ id: 42 }, '1'), secret)).toBeNull();
  expect(verifyInitData(signed({ id: 42 }, String(Math.floor(Date.now()/1000)+120)), secret)).toBeNull();
});
it.each([null, [], { id: -42 }, { id: 1.5 }, { id: Number.MAX_SAFE_INTEGER + 1 }, { id: '42' }])('rejects malformed signed user data without throwing: %j', user => {
  expect(verifyInitData(signed(user), secret)).toBeNull();
});
