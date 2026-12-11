import { beforeEach, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const m = vi.hoisted(() => ({ add: vi.fn(), ids: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'session-token' }), set: vi.fn() }) }));
vi.mock('@/lib/wishlist-identity', () => ({ wishlistIdentityToken: async () => 'session-token' }));
vi.mock('@/lib/db/wunschliste', () => ({ wunschlisteHinzufuegen: m.add, wunschlisteIds: m.ids, wunschlisteProdukte: vi.fn(), wunschlisteEntfernen: vi.fn() }));
import { POST } from '@/app/api/wunschliste/route';
beforeEach(() => { vi.resetAllMocks(); m.ids.mockResolvedValue(['p']); });
it.each([true, false])('acknowledges whether this request actually inserted a favourite (%s)', async added => {
  m.add.mockResolvedValue(added);
  const response = await POST(new NextRequest('https://example.test/api/wunschliste', { method: 'POST', body: JSON.stringify({ produkt_id: 'p' }) }));
  expect(await response.json()).toEqual({ ok: true, ids: ['p'], added });
});
