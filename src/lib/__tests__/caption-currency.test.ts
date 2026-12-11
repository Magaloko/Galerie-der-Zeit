import { expect, it } from 'vitest';
import { parseCaptionPrice } from '@/lib/telegram/caption-preis';

it.each([
  ['Preis: 120 EUR', 120, 'EUR'], ['120,50 €', 120.5, 'EUR'],
  ['$ 1,250.50', 1250.5, 'USD'], ['1.250,50 EUR', 1250.5, 'EUR'],
  ['45 000 ₸', 45000, 'KZT'], ['Цена: 45000 KZT', 45000, 'KZT'],
  ['1 200,50 руб.', 1200.5, 'RUB'], ['45000 тенге', 45000, 'KZT'],
])('parses %s without losing currency or decimals', (line, amount, currency) => {
  expect(parseCaptionPrice(line as string)).toEqual({ amount, currency });
});

it.each(['1950', 'Цена: 120', '120 GBP', 'Цена: 120 GBP', '120 EUR USD',
  'Цена: 120 EUR или 140 USD', '1,250 EUR', '1.250 EUR', '1.2.3 EUR',
  '-120 EUR', '0 EUR', '1 EUR', 'Infinity EUR', '120 EUR описание', 'Ваза 120 EUR',
  '1 23 EUR', '100000000001 EUR'])('leaves ambiguous or invalid input %s for review', line => {
  expect(parseCaptionPrice(line)).toBeNull();
});
