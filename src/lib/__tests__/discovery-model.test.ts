import { expect, it } from 'vitest';
import { buildDiscoveryQuery, classifySwipe, discoveryProductDto } from '@/lib/discovery/model';

it.each([[100, 10, 'save'], [-100, 0, 'skip'], [5, -110, 'ask'], [0, 110, null], [30, 0, null], [80, -80, null]])('classifies deliberate direction %s/%s', (x, y, expected) => {
  expect(classifySwipe(Number(x), Number(y))).toBe(expected);
});
it('preserves selected filters without copying view or private query data', () => {
  const query = buildDiscoveryQuery({ kat: 'uhren', q: 'Cartier & gold', min: 100, max: 900, era: '1960-е', zustand: 'gut', material: 'Gold', sale: true, sort: 'preis_asc' });
  const parsed = new URLSearchParams(query);
  expect(Object.fromEntries(parsed)).toEqual({ kat: 'uhren', q: 'Cartier & gold', min: '100', max: '900', era: '1960-е', zustand: 'gut', material: 'Gold', sale: '1', sort: 'preis_asc' });
});
it('never serializes private metadata, exact stock or teaser prices', () => {
  const dto = discoveryProductDto({ id: 'p', slug: 'watch', name: 'Часы', preis: 987654, originalpreis: 999999, b2c_mode: 'teaser', lagerbestand: 12, einkaufspreis: 15, meta: { sourcing: 'private' }, hauptbild_url: '/uploads/watch.jpg' });
  expect(dto.price).toBeNull();
  expect(JSON.stringify(dto)).not.toMatch(/987654|999999|sourcing|einkaufspreis|lagerbestand/);
});
