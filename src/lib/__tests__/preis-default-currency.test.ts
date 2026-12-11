import { afterEach, expect, it, vi } from 'vitest';
afterEach(()=>{vi.unstubAllEnvs();vi.resetModules();});
it.each(['','invalid','EUR','USD','RUB','KZT'])('formats safely with configured default %s',async currency=>{
  vi.stubEnv('NEXT_PUBLIC_DEFAULT_CURRENCY',currency);
  vi.resetModules();
  const {formatPreis}=await import('@/lib/utils/preis');
  expect(formatPreis(123)).toBe(formatPreis(123,['EUR','USD','RUB','KZT'].includes(currency)?currency as 'EUR'|'USD'|'RUB'|'KZT':'KZT'));
  expect(formatPreis(123,'EUR')).toContain('€');
});
