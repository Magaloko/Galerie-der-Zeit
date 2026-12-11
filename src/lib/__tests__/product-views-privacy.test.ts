import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const m = vi.hoisted(() => ({ log: vi.fn() }));
vi.mock('@/lib/db/product-metrics', () => ({ logProductView: m.log }));
import { POST } from '@/app/api/product-views/route';

const productId = '12345678-1234-4234-8234-123456789abc';
async function post(body: object, headers: Record<string, string> = {}) {
  return POST(new NextRequest('https://example.test/api/product-views', {
    method: 'POST', headers: { origin: 'https://example.test', cookie: 'vm_consent_analytics=1', 'content-type': 'application/json', ...headers }, body: JSON.stringify({ product_id: productId, ...body }),
  }));
}
beforeEach(() => { vi.clearAllMocks(); m.log.mockResolvedValue(true); });

describe('product view privacy boundary', () => {
  it.each(['', 'vm_consent_analytics=0'])('skips persistence without affirmative consent (%s)', async cookie => {
    expect((await post({}, { cookie })).status).toBe(200);
    expect(m.log).not.toHaveBeenCalled();
  });
  it('rejects cross-site requests even when the consent cookie is present', async () => {
    expect((await post({}, { origin: 'https://attacker.test', 'sec-fetch-site': 'cross-site' })).status).toBe(403);
    expect(m.log).not.toHaveBeenCalled();
  });
  it('persists only referrer hostname, stripping path, credentials, query and fragment', async () => {
    expect((await post({ referrer: 'https://name:secret@instagram.com/private?token=secret#email' })).status).toBe(200);
    expect(m.log).toHaveBeenCalledWith(expect.objectContaining({ produkt_id: productId, referrer: 'instagram.com' }));
    expect(JSON.stringify(m.log.mock.calls)).not.toMatch(/secret|private|token|email/);
  });
  it('does not fall back to a raw Referer header when client referrer is absent', async () => {
    expect((await post({}, { referer: 'https://example.test/kunde/reset?token=SECRET#private' })).status).toBe(200);
    expect(m.log).toHaveBeenCalledWith(expect.objectContaining({ referrer: 'direct' }));
    expect(JSON.stringify(m.log.mock.calls)).not.toContain('SECRET');
  });
  it('handles invalid client referrer as direct', async () => {
    await post({ referrer: 'not-a-url?email=private@example.test' });
    expect(m.log).toHaveBeenCalledWith(expect.objectContaining({ referrer: 'direct' }));
  });
});
