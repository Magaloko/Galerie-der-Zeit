import { beforeEach, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import sharp from 'sharp';
const m = vi.hoisted(() => ({ verify: vi.fn(), store: vi.fn(), legacy: vi.fn(), query: vi.fn(), notify: vi.fn(), tgAdmin: vi.fn(), webAdmin: vi.fn() }));
vi.mock('@/lib/telegram/webapp-auth', () => ({ loadBotTokenForAuth: async () => 'fixture-bot', verifyInitData: m.verify }));
vi.mock('@/lib/telegram/webapp-session', () => ({ getWebAppSession: async () => null }));
vi.mock('@/lib/db/customers', () => ({ customerById: vi.fn() }));
vi.mock('@/lib/db/lead-photos', () => ({ storeContactLead: m.store }));
vi.mock('@/lib/db/leads', () => ({ leadAusKanalErstellen: m.legacy }));
vi.mock('@/lib/db', () => ({ query: m.query }));
vi.mock('@/lib/notifications/lead-notify', () => ({ notifyNewLead: m.notify }));
vi.mock('@/lib/utils/rate-limit', () => ({ rateLimitAsync: async () => ({ erlaubt: true }), getClientIp: () => '127.0.0.1', tooManyRequestsResponse: vi.fn() }));
vi.mock('@/lib/vip/auth', () => ({ requireVipAdmin: m.tgAdmin }));
vi.mock('@/lib/auth/config', () => ({ requireAdminSession: m.webAdmin }));
import { POST } from '@/app/api/telegram/kontakt/route';
import { GET } from '@/app/api/lead-photos/[id]/route';
const id = '11111111-1111-4111-8111-111111111111';
beforeEach(() => {
  vi.resetAllMocks(); m.verify.mockReturnValue({ user: { id: 123, first_name: 'Client' } });
  m.store.mockResolvedValue({ id, created: true }); m.legacy.mockResolvedValue({ id, created: true });
  m.notify.mockResolvedValue(undefined); m.query.mockResolvedValue({ rows: [] });
  m.tgAdmin.mockResolvedValue(null); m.webAdmin.mockResolvedValue(null);
});
it('accepts signed multipart photos, normalizes them and saves one private request', async () => {
  const png = await sharp({ create: { width: 2, height: 3, channels: 3, background: 'blue' } }).png().toBuffer();
  const body = new FormData(); body.set('text', '?'); body.set('request_id', id);
  body.set('photos', new File([new Uint8Array(png)], 'vase.png', { type: 'image/png' }));
  const result = await POST(new NextRequest('http://localhost/api/telegram/kontakt', { method: 'POST', headers: { 'X-Telegram-Init-Data': 'signed-telegram-data-fixture' }, body }));
  expect(result.status).toBe(200);
  expect(m.store.mock.calls[0][0]).toMatchObject({ text: '?', externe_id: `tg-miniapp:123:${id}` });
  expect((await sharp(m.store.mock.calls[0][1][0]).metadata()).format).toBe('webp');
});
it('rejects unauthenticated multipart before accessing the upload body', async () => {
  m.verify.mockReturnValue(null);
  const request = new NextRequest('http://localhost', { method: 'POST', headers: { 'Content-Type': 'multipart/form-data; boundary=x' } });
  Object.defineProperty(request, 'body', { get() { throw new Error('must not read unauthenticated files'); } });
  expect((await POST(request)).status).toBe(401); expect(m.store).not.toHaveBeenCalled();
});
it('retains the existing text-only JSON contract and does not re-notify an idempotent retry', async () => {
  m.store.mockResolvedValue({ id, created: false });
  const result = await POST(new NextRequest('http://localhost', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ initData: 'signed-telegram-data-fixture', text: 'Ищу вазу' }) }));
  expect(result.status).toBe(200); expect(m.store).toHaveBeenCalledWith(expect.objectContaining({ text: 'Ищу вазу' }), []); expect(m.notify).not.toHaveBeenCalled();
});
it('never reads a private photo for an unauthenticated visitor', async () => {
  expect((await GET(new Request('http://localhost'), { params: Promise.resolve({ id }) })).status).toBe(404);
  expect(m.query).not.toHaveBeenCalled();
});
it('serves private image bytes to a verified Telegram admin without public caching', async () => {
  m.tgAdmin.mockResolvedValue({ id: 'admin' }); m.query.mockResolvedValue({ rows: [{ image_data: Buffer.from('private-image') }] });
  const result = await GET(new Request('http://localhost'), { params: Promise.resolve({ id }) });
  expect(result.status).toBe(200); expect(result.headers.get('Cache-Control')).toBe('private, no-store');
  expect(result.headers.get('Content-Type')).toBe('image/webp'); expect(await result.text()).toBe('private-image');
});
it('rejects corrupt and excessive photos without saving or notifying the team', async () => {
  for (const count of [1, 4]) {
    const body = new FormData(); body.set('text', 'Фото предмета');
    for (let i=0;i<count;i++) body.append('photos',new File(['not-image'],'bad.jpg',{type:'image/jpeg'}));
    const result = await POST(new NextRequest('http://localhost',{method:'POST',headers:{'X-Telegram-Init-Data':'signed-telegram-data-fixture'},body}));
    expect(result.status).toBe(422);
  }
  expect(m.store).not.toHaveBeenCalled();expect(m.notify).not.toHaveBeenCalled();
});
it('rejects an oversized declared body and ignores forged attachment URLs in legacy JSON', async () => {
  const result = await POST(new NextRequest('http://localhost',{method:'POST',headers:{'X-Telegram-Init-Data':'signed-telegram-data-fixture','Content-Type':'multipart/form-data; boundary=x','Content-Length':String(40*1024*1024)}}));
  expect(result.status).toBe(413);expect(m.store).not.toHaveBeenCalled();
  await POST(new NextRequest('http://localhost',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({initData:'signed-telegram-data-fixture',text:'Ищу вазу',attachments:[{url:'https://attacker.invalid/photo'}]})}));
  expect(m.store.mock.calls[0][0]).not.toHaveProperty('attachments');expect(m.store.mock.calls[0][1]).toEqual([]);
});
it('allows an active web admin and denies a disabled account or invalid image id', async () => {
  m.webAdmin.mockResolvedValue({user:{id}});m.query.mockResolvedValueOnce({rows:[{id}]}).mockResolvedValueOnce({rows:[{image_data:Buffer.from('photo')}]});
  expect((await GET(new Request('http://localhost'),{params:Promise.resolve({id})})).status).toBe(200);
  m.query.mockResolvedValue({rows:[]});
  expect((await GET(new Request('http://localhost'),{params:Promise.resolve({id})})).status).toBe(404);
  m.query.mockClear();
  expect((await GET(new Request('http://localhost'),{params:Promise.resolve({id:'../private'})})).status).toBe(404);expect(m.query).not.toHaveBeenCalled();
});
