import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ auth: vi.fn(), update: vi.fn(), create: vi.fn() }));
vi.mock('@/lib/vip/auth', () => ({ requireVipAdmin: mocks.auth }));
vi.mock('@/lib/db/telegram-tasks', () => ({ updateTelegramTask: mocks.update }));
vi.mock('@/lib/db/crm', () => ({ taskErstellen: mocks.create }));
import { updateTelegramTaskAction, createTelegramTaskAction } from '@/app/(telegram)/tg/admin/tasks/actions';
const input = { id: '11111111-1111-4111-8111-111111111111', status: 'in_arbeit', note: 'Позвонить завтра', claim: true };
describe('Telegram task mutations', () => {
  beforeEach(() => { vi.resetAllMocks(); mocks.auth.mockResolvedValue({ id: 'admin' }); mocks.update.mockResolvedValue({ preview_id: null }); });
  it('requires a fresh active admin on every mutation', async () => {
    await expect(updateTelegramTaskAction(input)).resolves.toEqual({ ok: true });
    mocks.auth.mockResolvedValue(null);
    expect((await updateTelegramTaskAction(input)).ok).toBe(false);
    expect(mocks.update).toHaveBeenCalledTimes(1);
  });
  it.each([{ status: 'invented' }, { id: 'bad-id' }, { note: 'x'.repeat(2001) }, { claim: 'true' }, { customer_id: input.id }])('rejects invalid or extra client fields: %j', async bad => {
    expect((await updateTelegramTaskAction({ ...input, ...bad } as never)).ok).toBe(false);
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it('takes owner only from authenticated admin and surfaces failures', async () => {
    await updateTelegramTaskAction(input);
    expect(mocks.update).toHaveBeenCalledWith('admin', input);
    mocks.update.mockRejectedValue(new Error('DB unavailable'));
    expect(await updateTelegramTaskAction(input)).toMatchObject({ ok: false, error: expect.any(String) });
  });
});

const creation = { title: ' Позвонить ', note: ' Уточнить доставку ', priority: 'normal', due: '2026-11-25T12:00:00+05:00', claim: true };
describe('Telegram task creation', () => {
  beforeEach(() => { vi.resetAllMocks(); mocks.auth.mockResolvedValue({ id: 'admin' }); mocks.create.mockResolvedValue({ id: input.id }); });
  it('creates in the existing CRM with creator and owner taken only from the fresh admin', async () => {
    expect(await createTelegramTaskAction(creation)).toEqual({ok:true});
    expect(mocks.create).toHaveBeenCalledWith({titel:'Позвонить',beschreibung:'Уточнить доставку',prioritaet:'normal',faellig_am:creation.due,erstellt_von:'admin',zugewiesen_an:'admin',quelle:'mini-app'});
  });
  it('supports optional due date and unassigned tasks', async () => {
    await createTelegramTaskAction({...creation,due:'',claim:false});
    expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({faellig_am:undefined,zugewiesen_an:undefined}));
  });
  it('rejects revoked access without a write', async () => {
    mocks.auth.mockResolvedValue(null);
    expect((await createTelegramTaskAction(creation)).ok).toBe(false);
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it.each([{title:' '},{title:'x'.repeat(201)},{note:'x'.repeat(2001)},{priority:'invented'},{due:'tomorrow'},{due:'2026-11-25T12:00'},{claim:'true'},{erstellt_von:input.id}])('rejects invalid or extra creation fields %j',async bad=>{
    expect((await createTelegramTaskAction({...creation,...bad} as never)).ok).toBe(false);
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it('returns a recoverable error on storage failure',async()=>{
    mocks.create.mockRejectedValue(new Error('DB down'));
    expect(await createTelegramTaskAction(creation)).toMatchObject({ok:false,error:expect.any(String)});
  });
});
