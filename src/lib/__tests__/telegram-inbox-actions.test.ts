import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ auth: vi.fn(), update: vi.fn() }));
vi.mock('@/lib/vip/auth', () => ({ requireVipAdmin: mocks.auth }));
vi.mock('@/lib/db/telegram-inbox', () => ({ updateTelegramLead: mocks.update }));
import { updateTelegramLeadAction } from '@/app/(telegram)/tg/admin/inbox/[id]/actions';
const input = { id: '11111111-1111-4111-8111-111111111111', status: 'in_arbeit', note: 'Уточнить доставку', claim: true };
describe('Inbox internal workflow', () => {
  beforeEach(() => { vi.resetAllMocks(); mocks.auth.mockResolvedValue({ id: 'admin' }); });
  it('authenticates every mutation and binds owner to that admin', async () => {
    expect(await updateTelegramLeadAction(input)).toEqual({ ok: true });
    expect(mocks.update).toHaveBeenCalledWith('admin', input);
    mocks.auth.mockResolvedValue(null);
    expect((await updateTelegramLeadAction(input)).ok).toBe(false);
    expect(mocks.update).toHaveBeenCalledTimes(1);
  });
  it.each([{ id: 'bad' }, { status: 'done' }, { note: 'x'.repeat(2001) }, { customer_id: input.id }, { richtung: 'outbound' }])('rejects invalid fields or external-send requests: %j', async bad => {
    expect((await updateTelegramLeadAction({ ...input, ...bad } as never)).ok).toBe(false);
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it('does not report DB errors as success', async () => {
    mocks.update.mockRejectedValue(new Error('failure'));
    expect((await updateTelegramLeadAction(input)).ok).toBe(false);
  });
});
