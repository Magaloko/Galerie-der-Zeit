import { beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ auth: vi.fn(), load: vi.fn(), clear: vi.fn(), sync: vi.fn(), remove: vi.fn(), audit: vi.fn(), cache: vi.fn() }));
vi.mock('@/lib/vip/auth', () => ({ requireVipAdmin: m.auth }));
vi.mock('@/lib/telegram/product-channel-recovery', () => ({ loadProductChannelRecovery: m.load, clearConfirmedProductChannelPosts: m.clear, ProductChannelRecoveryBlocked: class extends Error {} }));
vi.mock('@/lib/telegram/product-channel-sync', () => ({ synchronizeProductChannel: m.sync }));
vi.mock('@/app/(telegram)/tg/admin/produkte/delete-action', () => ({ produktEntfernenAction: m.remove }));
vi.mock('@/lib/db/audit-log', () => ({ auditLog: m.audit }));
vi.mock('@/lib/cache/public-catalog', () => ({ revalidatePublicCatalogCache: m.cache }));
import { loadProductChannelRecoveryAction, recoverProductChannelAction } from '@/app/(telegram)/tg/admin/produkte/channel-recovery-action';
const input = { id: '10000000-0000-4000-8000-000000000001', name: 'Ваза', postIds: ['20000000-0000-4000-8000-000000000002'], confirmedDeleted: true as const, intent: 'publish' as const };
beforeEach(() => { vi.clearAllMocks(); m.auth.mockResolvedValue({ id: 'admin' }); m.load.mockResolvedValue([]); m.clear.mockResolvedValue(undefined); m.sync.mockResolvedValue({ ok: true, posted: true }); m.remove.mockResolvedValue({ ok: true }); });
it('requires a fresh authenticated admin before loading or recovering', async () => {
  m.auth.mockResolvedValue(null);
  expect((await loadProductChannelRecoveryAction(input.id)).ok).toBe(false);
  expect((await recoverProductChannelAction(input)).ok).toBe(false);
  expect(m.load).not.toHaveBeenCalled(); expect(m.clear).not.toHaveBeenCalled();
});
it('loads only a validated UUID', async () => {
  expect((await loadProductChannelRecoveryAction('bad')).ok).toBe(false);
  expect(m.load).not.toHaveBeenCalled();
  expect(await loadProductChannelRecoveryAction(input.id)).toEqual({ ok: true, posts: [] });
});
it.each([{ confirmedDeleted: false }, { postIds: [] }, { postIds: [input.postIds[0], input.postIds[0]] }, { extra: true }, { intent: 'resend' }])('rejects invalid recovery confirmation %j', async changes => {
  expect((await recoverProductChannelAction({ ...input, ...changes } as typeof input)).ok).toBe(false);
  expect(m.clear).not.toHaveBeenCalled(); expect(m.sync).not.toHaveBeenCalled();
});
it('publishes through existing synchronization exactly once after consuming confirmation', async () => {
  expect((await recoverProductChannelAction(input)).ok).toBe(true);
  expect(m.clear).toHaveBeenCalledWith(expect.objectContaining({ id: input.id, postIds: input.postIds, actorId: 'admin' }));
  expect(m.sync).toHaveBeenCalledExactlyOnceWith(input.id, true);
  expect(m.remove).not.toHaveBeenCalled(); expect(m.cache).toHaveBeenCalled();
});
it('does not clear again or retry when the new send is ambiguous', async () => {
  m.sync.mockResolvedValue({ ok: false, error: 'Проверьте канал' });
  expect((await recoverProductChannelAction(input)).ok).toBe(false);
  expect(m.clear).toHaveBeenCalledTimes(1); expect(m.sync).toHaveBeenCalledTimes(1);
});
it('reuses the guarded deletion action after clearing old receipts', async () => {
  expect((await recoverProductChannelAction({ ...input, intent: 'delete' })).ok).toBe(true);
  expect(m.remove).toHaveBeenCalledExactlyOnceWith({ id: input.id, name: input.name, confirmed: true });
  expect(m.sync).not.toHaveBeenCalled();
});
it('does not publish when confirmation was stale or reset failed', async () => {
  m.clear.mockRejectedValue(new Error('database unavailable'));
  expect((await recoverProductChannelAction(input)).ok).toBe(false);
  expect(m.sync).not.toHaveBeenCalled();
});
