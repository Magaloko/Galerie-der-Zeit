import { describe, expect, it } from 'vitest';
import { shippingNotificationLabel, shippingCanRetry, shippingSavedMessage, shippingTrackingUrlOverride } from '@/lib/shipping/presentation';

describe('seller shipping feedback', () => {
  it('keeps committed shipment success distinct from delivery failure', () => {
    expect(shippingSavedMessage('failed')).toContain('Отправка сохранена');
    expect(shippingSavedMessage('failed')).toContain('не отправлено');
    expect(shippingSavedMessage('unavailable')).toContain('недоступно');
  });
  it('never offers a blind retry for ambiguous or superseded delivery', () => {
    for (const status of ['uncertain', 'superseded', 'sending', 'sent'] as const) expect(shippingCanRetry(status)).toBe(false);
    for (const status of ['pending', 'failed', 'unavailable'] as const) expect(shippingCanRetry(status)).toBe(true);
    expect(shippingNotificationLabel('uncertain')).toContain('вручную');
  });
  it('does not retain an automatically generated URL when correcting the tracking number', () => {
    expect(shippingTrackingUrlOverride('AT123456', 'https://www.post.at/v2/tnt/sendungssuche?snr=AT123456', 'austrian_post')).toBe('');
    expect(shippingTrackingUrlOverride('AT123456', 'https://example.test/custom', 'austrian_post')).toBe('https://example.test/custom');
    expect(shippingTrackingUrlOverride('AT123456', 'https://example.test/custom', 'other')).toBe('https://example.test/custom');
  });
});
