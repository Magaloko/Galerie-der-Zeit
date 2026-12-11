import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ auth: vi.fn(), remove: vi.fn(), revalidate: vi.fn() }));
vi.mock('@/lib/vip/auth', () => ({ requireVipAdmin: mocks.auth }));
vi.mock('@/lib/db/telegram-inbox', () => ({ deleteTelegramConversation: mocks.remove }));
vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidate }));
import { deleteTelegramConversationAction } from '@/app/(telegram)/tg/admin/inbox/delete-action';
const input = { id: '11111111-1111-4111-8111-111111111111', confirmed: true };

describe('delete inbox conversation action', () => {
  beforeEach(() => { vi.resetAllMocks(); mocks.auth.mockResolvedValue({ id: 'admin' }); });
  it('requires a fresh admin session on every call', async () => {
    mocks.auth.mockResolvedValue(null);
    expect((await deleteTelegramConversationAction(input)).ok).toBe(false);
    expect(mocks.remove).not.toHaveBeenCalled();
  });
  it.each([{ id: 'bad' }, { confirmed: false }, { confirmed: undefined }, { adminId: 'another' }])('rejects invalid or unconfirmed deletion: %j', async bad => {
    expect((await deleteTelegramConversationAction({ ...input, ...bad } as never)).ok).toBe(false);
    expect(mocks.remove).not.toHaveBeenCalled();
  });
  it('binds the actor to the session and refreshes list, detail and admin views', async () => {
    expect(await deleteTelegramConversationAction(input)).toEqual({ ok: true });
    expect(mocks.remove).toHaveBeenCalledWith('admin', input.id);
    expect(mocks.revalidate).toHaveBeenCalledWith('/tg/admin/inbox');
    expect(mocks.revalidate).toHaveBeenCalledWith(`/tg/admin/inbox/${input.id}`);
    expect(mocks.revalidate).toHaveBeenCalledWith('/app/leads');
  });
  it('reports failure and does not invalidate views on DB failure', async () => {
    mocks.remove.mockRejectedValue(new Error('private DB details'));
    const result = await deleteTelegramConversationAction(input);
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain('private DB details');
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });
});
