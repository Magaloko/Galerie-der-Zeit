import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const worker = vi.hoisted(() => vi.fn());
vi.mock('@/lib/shipping/notifications', () => ({ processPendingShippingNotifications: worker }));
import { GET } from '../route';

describe('shipping cron authorization', () => {
  beforeEach(() => { vi.stubEnv('CRON_SECRET', 'cron-test-secret'); worker.mockReset(); });
  afterEach(() => vi.unstubAllEnvs());
  it('rejects missing/incorrect authentication before processing jobs', async () => {
    expect((await GET(new NextRequest('https://test.invalid/api/cron/shipping-notifications'))).status).toBe(401);
    expect((await GET(new NextRequest('https://test.invalid/api/cron/shipping-notifications', { headers: { 'x-cron-secret': 'wrong' } }))).status).toBe(401);
    expect(worker).not.toHaveBeenCalled();
  });
  it('returns only JSON-safe counters for authenticated requests', async () => {
    worker.mockResolvedValue({ candidates: 1, sent: 1, pending: 0, sending: 0, failed: 0, uncertain: 0, unavailable: 0, superseded: 0 });
    const response = await GET(new NextRequest('https://test.invalid/api/cron/shipping-notifications', { headers: { 'x-cron-secret': 'cron-test-secret' } }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, candidates: 1, sent: 1 });
  });
  it('sanitizes worker/database errors', async () => {
    worker.mockRejectedValue(new Error('private database credential'));
    const response = await GET(new NextRequest('https://test.invalid/api/cron/shipping-notifications', { headers: { 'x-cron-secret': 'cron-test-secret' } }));
    expect(response.status).toBe(503);
    expect(JSON.stringify(await response.json())).not.toContain('credential');
  });
});
