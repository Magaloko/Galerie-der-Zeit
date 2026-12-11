import { beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ auth: vi.fn(), save: vi.fn(), retry: vi.fn(), info: vi.fn(), query: vi.fn() }));
vi.mock('@/lib/db', () => ({ query: m.query }));
vi.mock('@/lib/telegram/webapp-session', () => ({ getWebAppSession: m.auth }));
vi.mock('@/lib/shipping/service', () => ({ saveOrderShipment: m.save, retryOrderShippingNotification: m.retry }));
vi.mock('@/lib/db/shipping', () => ({ getOrderShippingAdmin: m.info }));
vi.mock('@/lib/telegram/product-channel-sync', () => ({ synchronizeProductChannel: vi.fn() }));
vi.mock('@/lib/telegram/product-publication', () => ({ publishReviewedTelegramProduct: vi.fn() }));
vi.mock('@/lib/storage/upload', () => ({ bildVerarbeiten: vi.fn() }));
import { orderVersendenTgAction, orderShippingRetryTgAction } from '@/app/(telegram)/tg/admin/actions';
beforeEach(() => { vi.clearAllMocks(); m.auth.mockResolvedValue({ role: 'admin', subjectId: 'actual-admin', tgId: 123 }); m.query.mockResolvedValue({ rows: [{ id: 'actual-admin', email: 'seller@example.test' }] }); });
it('passes the authenticated Telegram actor into the shared shipping transaction', async () => {
  m.save.mockResolvedValue({ eventId: 'event', changed: true, notificationStatus: 'failed' });
  const result = await orderVersendenTgAction('order', { nummer: 'AT123456' });
  expect(m.save).toHaveBeenCalledWith(expect.objectContaining({ actorId: 'actual-admin', actorEmail: 'seller@example.test', carrier: 'austrian_post', trackingNumber: 'AT123456', orderId: 'order' }));
  expect(result).toEqual(expect.objectContaining({ ok: true, message: expect.stringContaining('не отправлено') }));
});
it.each([null, { role: 'customer', subjectId: 'customer' }])('denies nonadmin shipping and retry', async session => {
  m.auth.mockResolvedValue(session);
  expect((await orderVersendenTgAction('order', { nummer: 'AT123456' })).ok).toBe(false);
  expect((await orderShippingRetryTgAction('order', 'event')).ok).toBe(false);
  expect(m.save).not.toHaveBeenCalled(); expect(m.retry).not.toHaveBeenCalled();
});
it('does not blindly retry an uncertain Telegram delivery', async () => {
  m.info.mockResolvedValue({ latestNotification: { eventId: 'event', status: 'uncertain' } });
  expect((await orderShippingRetryTgAction('order', 'event')).ok).toBe(false);
  expect(m.retry).not.toHaveBeenCalled();
});
it('rejects a revoked admin binding despite the old signed admin cookie', async () => {
  m.query.mockResolvedValue({ rows: [] });
  expect((await orderVersendenTgAction('order', { nummer: 'AT123456' })).ok).toBe(false);
  expect(m.save).not.toHaveBeenCalled();
});
