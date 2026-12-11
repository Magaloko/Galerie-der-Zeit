import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ auth: vi.fn(), save: vi.fn(), retry: vi.fn(), adminInfo: vi.fn() }));
vi.mock('@/lib/auth/config', () => ({ requireAdminSession: mocks.auth }));
vi.mock('@/lib/shipping/service', () => ({ saveOrderShipment: mocks.save, retryOrderShippingNotification: mocks.retry }));
vi.mock('@/lib/db/audit-log', () => ({ auditLog: vi.fn() }));
vi.mock('@/lib/module-base-server', () => ({ getModuleBase: vi.fn() }));
vi.mock('@/lib/db/shipping', () => ({ getOrderShippingAdmin: mocks.adminInfo }));
import { trackingAktualisierenAction, shippingNotificationRetryAction } from '@/app/(admin)/admin/bestellungen/actions';
import { revalidatePath } from 'next/cache';

describe('authenticated shipping action', () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.auth.mockResolvedValue({ user: { id: 'seller', email: 'seller@example.test' } }); });
  it('does not write without the current admin session', async () => {
    mocks.auth.mockResolvedValue(null);
    expect((await trackingAktualisierenAction('order', new FormData())).ok).toBe(false);
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it('passes current actor and carrier to shared shipping service and refreshes customer views', async () => {
    mocks.save.mockResolvedValue({ changed: true, eventId: 'event', notificationStatus: 'failed' });
    const fd = new FormData(); fd.set('tracking_nummer', 'AT123'); fd.set('tracking_carrier', 'austrian_post');
    const result = await trackingAktualisierenAction('order', fd);
    expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({ orderId: 'order', trackingNumber: 'AT123', carrier: 'austrian_post', actorId: 'seller', actorEmail: 'seller@example.test' }));
    expect(result).toEqual(expect.objectContaining({ ok: true, message: expect.stringContaining('не отправлено') }));
    expect(revalidatePath).toHaveBeenCalledWith('/tg/orders/order');
    expect(revalidatePath).toHaveBeenCalledWith('/app/bestellungen/order');
  });
  it('passes validation failures through without claiming a shipment was saved', async () => {
    mocks.save.mockRejectedValue(new Error('Tracking number is required'));
    const result = await trackingAktualisierenAction('order', new FormData());
    expect(result).toEqual({ ok: false, error: 'Tracking number is required' });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
  it.each(['uncertain', 'superseded', 'sent', 'sending'])('blocks retry for durable state %s', async status => {
    mocks.adminInfo.mockResolvedValue({ latestNotification: { eventId: 'event', status } });
    expect((await shippingNotificationRetryAction('order', 'event')).ok).toBe(false);
    expect(mocks.retry).not.toHaveBeenCalled();
  });
  it('blocks retrying a stale event and allows a current definitive failure', async () => {
    mocks.adminInfo.mockResolvedValue({ latestNotification: { eventId: 'new-event', status: 'failed' } });
    expect((await shippingNotificationRetryAction('order', 'old-event')).ok).toBe(false);
    expect(mocks.retry).not.toHaveBeenCalled();
    mocks.retry.mockResolvedValue('sent');
    expect((await shippingNotificationRetryAction('order', 'new-event')).ok).toBe(true);
    expect(mocks.retry).toHaveBeenCalledWith('order', 'new-event');
  });
});
