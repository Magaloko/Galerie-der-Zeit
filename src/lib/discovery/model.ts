import { normalizeProductLocation } from '@/lib/product-location';

export type SwipeDecision = 'save' | 'skip' | 'ask';
export interface DiscoverFilters {
  kat: string; q?: string; sort?: string; min?: number | null; max?: number | null;
  era?: string; zustand?: string; material?: string; sale?: boolean;
}
export interface DiscoverProduct {
  id: string; slug: string; name: string; category: string | null;
  price: number | null; currency: 'KZT' | 'EUR' | 'USD' | 'RUB';
  photo: string | null; condition: string | null; era: string | null;
  location: 'unknown' | 'almaty' | 'austria';
}
export interface DiscoverSource {
  id: string; slug: string; name: string; preis?: number | string | null;
  b2c_mode?: string; waehrung?: string | null; kategorie_name?: string | null;
  hauptbild_url?: string | null; zustand?: string | null; era?: string | null; versandstandort?: unknown;
}
export function publicPhotoUrl(value: unknown): value is string {
  return typeof value === 'string' && (/^https:\/\//i.test(value) || /^\/(?!\/)/.test(value));
}
export function discoveryProductDto<T extends DiscoverSource>(p: T): DiscoverProduct {
  const price = Number(p.preis);
  return {
    id: p.id, slug: p.slug, name: p.name, category: p.kategorie_name ?? null,
    price: p.b2c_mode === 'teaser' || p.preis == null || !Number.isFinite(price) ? null : price,
    currency: p.waehrung === 'EUR' || p.waehrung === 'USD' || p.waehrung === 'RUB' ? p.waehrung : 'KZT',
    photo: publicPhotoUrl(p.hauptbild_url) ? p.hauptbild_url : null,
    condition: p.zustand ?? null, era: p.era ?? null, location: normalizeProductLocation(p.versandstandort),
  };
}
export function buildDiscoveryQuery(filters: DiscoverFilters): string {
  const params = new URLSearchParams({ kat: filters.kat });
  if (filters.q?.trim()) params.set('q', filters.q.trim());
  for (const key of ['min', 'max'] as const) if (filters[key] != null) params.set(key, String(filters[key]));
  for (const key of ['era', 'zustand', 'material'] as const) if (filters[key]) params.set(key, filters[key]!);
  if (filters.sale) params.set('sale', '1');
  if (filters.sort && filters.sort !== 'neu') params.set('sort', filters.sort);
  return params.toString();
}
export function classifySwipe(x: number, y: number): SwipeDecision | null {
  if (Math.abs(x) >= 64 && Math.abs(x) > Math.abs(y) * 1.2) return x > 0 ? 'save' : 'skip';
  if (y <= -72 && Math.abs(y) > Math.abs(x) * 1.2) return 'ask';
  return null;
}
