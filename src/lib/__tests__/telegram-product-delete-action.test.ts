import { beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ auth: vi.fn(), remove: vi.fn(), cache: vi.fn(), path: vi.fn(), audit: vi.fn() }));
vi.mock('@/lib/vip/auth', () => ({ requireVipAdmin: m.auth }));
vi.mock('@/lib/telegram/product-delete', () => ({ deleteTelegramProduct: m.remove, ProductDeleteBlocked: class extends Error {} }));
vi.mock('@/lib/cache/public-catalog', () => ({ revalidatePublicCatalogCache: m.cache }));
vi.mock('next/cache', () => ({ revalidatePath: m.path }));
vi.mock('@/lib/db/audit-log', () => ({ auditLog: m.audit }));
import { produktEntfernenAction } from '@/app/(telegram)/tg/admin/produkte/delete-action';
import { ProductDeleteBlocked } from '@/lib/telegram/product-delete';
const input = { id: '11111111-1111-4111-8111-111111111111', name: 'Ваза', confirmed: true as const };
beforeEach(() => { vi.resetAllMocks(); m.auth.mockResolvedValue({ id: 'admin' }); });
it('requires an active admin and validates confirmation server-side', async () => {
  m.auth.mockResolvedValue(null);
  expect((await produktEntfernenAction(input)).ok).toBe(false);
  expect(m.remove).not.toHaveBeenCalled();
});
it.each([{ id: 'bad' }, { confirmed: false }, { name: '' }, { extra: true }])('rejects malformed requests %j', async bad => {
  expect((await produktEntfernenAction({ ...input, ...bad } as never)).ok).toBe(false);
  expect(m.remove).not.toHaveBeenCalled();
});
it('audits the authenticated actor and invalidates catalog and admin pages after success', async () => {
  expect(await produktEntfernenAction(input)).toEqual({ ok: true });
  expect(m.remove).toHaveBeenCalledWith(input.id, input.name);
  expect(m.audit).toHaveBeenCalledWith(expect.objectContaining({ actorId: 'admin', resourceId: input.id }));
  expect(m.cache).toHaveBeenCalledOnce();
  expect(m.path).toHaveBeenCalledWith('/tg/admin', 'layout');
});
it('returns an actionable blocker without invalidating caches', async () => {
  m.remove.mockRejectedValue(new ProductDeleteBlocked('Используйте «Скрыть».'));
  expect(await produktEntfernenAction(input)).toEqual({ ok: false, error: 'Используйте «Скрыть».' });
  expect(m.cache).not.toHaveBeenCalled();
});
it('does not expose database details for a foreign-key blocker', async () => {
  m.remove.mockRejectedValue({ code: '23503', detail: 'private database detail' });
  expect(await produktEntfernenAction(input)).toEqual({ ok: false, error: expect.stringContaining('Скрыть') });
});
