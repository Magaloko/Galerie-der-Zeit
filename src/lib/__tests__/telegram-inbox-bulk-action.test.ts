import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ auth: vi.fn(), mutate: vi.fn(), revalidate: vi.fn() }));
vi.mock('@/lib/vip/auth', () => ({ requireVipAdmin: mocks.auth }));
vi.mock('@/lib/db/telegram-inbox', () => ({ mutateTelegramConversations: mocks.mutate }));
vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidate }));
import { bulkInboxAction } from '@/app/(telegram)/tg/admin/inbox/bulk-action';
const id = '11111111-1111-4111-8111-111111111111';
const input = { ids: [id], operation: 'archive' as const };
describe('inbox batch authorization and validation', () => {
  beforeEach(() => { vi.resetAllMocks(); mocks.auth.mockResolvedValue({ id: 'admin' }); mocks.mutate.mockResolvedValue(1); });
  it('checks the current admin before any mutation', async () => {
    mocks.auth.mockResolvedValue(null);
    expect((await bulkInboxAction(input)).ok).toBe(false);
    expect(mocks.mutate).not.toHaveBeenCalled();
  });
  it.each([{ ids: [] }, { ids: Array(21).fill(id) }, { ids: [id, id] }, { ids: ['bad'] }, { operation: 'unknown' }, { operation: 'delete' }, { operation: 'delete', confirmed: false }, { actorId: 'other' }])('rejects an invalid or unconfirmed batch %j', async bad => {
    expect((await bulkInboxAction({ ...input, ...bad } as never)).ok).toBe(false);
    expect(mocks.mutate).not.toHaveBeenCalled();
  });
  it.each(['archive', 'restore', 'delete'] as const)('binds %s to the real admin and returns the actual affected count', async operation => {
    expect(await bulkInboxAction({ ...input, operation, confirmed: true })).toEqual({ ok: true, affected: 1 });
    expect(mocks.mutate).toHaveBeenCalledWith('admin', [id], operation);
    expect(mocks.revalidate).toHaveBeenCalledWith(`/tg/admin/inbox/${id}`);
  });
  it('never reports a transaction failure as success', async () => {
    mocks.mutate.mockRejectedValue(new Error('audit failed'));
    expect((await bulkInboxAction(input)).ok).toBe(false);
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });
});
