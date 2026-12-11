import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { katalogProdukte } from '@/lib/db/produkte-public';
import { discoveryGallery } from '@/lib/db/discovery';
import { discoveryProductDto } from '@/lib/discovery/model';

export const dynamic = 'force-dynamic';
const short = z.string().trim().max(160);
const schema = z.object({
  kat: short.min(1), q: short.optional(), seite: z.coerce.number().int().min(1).max(10000).default(1),
  sort: z.enum(['neu', 'preis_asc', 'preis_desc', 'name']).default('neu'),
  min: z.coerce.number().finite().min(0).max(1e12).optional(), max: z.coerce.number().finite().min(0).max(1e12).optional(),
  era: short.optional(), material: short.optional(), sale: z.literal('1').optional(),
  zustand: z.enum(['sehr_gut', 'gut', 'akzeptabel', 'restauriert']).optional(),
}).refine(p => p.min == null || p.max == null || p.min <= p.max);
const headers = { 'Cache-Control': 'no-store' };

/** Public-only even for logged-in admins. No admin list/detail endpoint reuse. */
export async function GET(req: NextRequest) {
  try {
    const slug = req.nextUrl.searchParams.get('slug');
    if (slug !== null) {
      if (!slug.trim() || slug.length > 200) return NextResponse.json({ error: 'Invalid piece' }, { status: 400, headers });
      const gallery = await discoveryGallery(slug);
      return gallery ? NextResponse.json(gallery, { headers }) : NextResponse.json({ error: 'Piece is no longer available' }, { status: 404, headers });
    }
    const parsed = schema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
    if (!parsed.success) return NextResponse.json({ error: 'Invalid filters' }, { status: 400, headers });
    const p = parsed.data;
    const data = await katalogProdukte({
      seite: p.seite, limit: 20, kategorie: p.kat, suche: p.q, sortierung: p.sort,
      min_preis: p.min, max_preis: p.max, era: p.era, material: p.material,
      zustand: p.zustand, nur_reduziert: p.sale === '1', nur_verfuegbar: true,
    });
    const items = data.items.filter(p => p.aktiv !== false && !p.verkauft && !p.reserviert && p.lagerbestand > 0 && p.b2c_mode !== 'hidden').map(discoveryProductDto);
    return NextResponse.json({ items, page: data.seite, total: data.gesamt, hasMore: data.seite < data.seiten }, { headers });
  } catch {
    return NextResponse.json({ error: 'Could not load selection. Please try again.' }, { status: 503, headers });
  }
}
