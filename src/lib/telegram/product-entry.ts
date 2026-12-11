import { query } from '@/lib/db';
import { parseInstagramStart, parseJournalStart, parseProductStart } from './navigation';

/** A start parameter is only a public navigation hint, never an identity or permission. */
export async function productStartDestination(value: string): Promise<string | null> {
  const ig = parseInstagramStart(value);
  if (ig) {
    const params = new URLSearchParams();
    if (ig.kategorie) params.set('kat', ig.kategorie);
    if (ig.typ) params.set('typ', ig.typ);
    const qs = params.toString();
    return qs ? `/tg/instagram?${qs}` : '/tg/instagram';
  }
  const journal = parseJournalStart(value);
  if (journal) {
    if (!journal.slug && !journal.id) return '/tg/journal';
    const post = journal.id
      ? (await query<{ slug: string }>(
          `SELECT slug FROM sebo.journal_posts
           WHERE id = $1 AND veroeffentlicht = true AND veroeffentlicht_am <= now()
           LIMIT 1`,
          [journal.id],
        )).rows[0]
      : (await query<{ slug: string }>(
          `SELECT slug FROM sebo.journal_posts
           WHERE slug = $1 AND veroeffentlicht = true AND veroeffentlicht_am <= now()
           LIMIT 1`,
          [journal.slug],
        )).rows[0];
    return post ? `/tg/journal/${encodeURIComponent(post.slug)}` : '/tg/journal';
  }
  const entry = parseProductStart(value);
  if (!entry) return null;
  const product = (await query<{ id: string; slug: string; name: string }>(`SELECT p.id,p.slug,p.name
    FROM sebo.produkte p LEFT JOIN sebo.kategorien k ON k.id=p.kategorie_id
    WHERE p.id=$1 AND p.aktiv=true AND p.veroeffentlicht_am IS NOT NULL
      AND p.b2c_mode IN ('visible','teaser') AND p.verkauft=false AND p.lagerbestand>0
      AND (p.kategorie_id IS NULL OR k.aktiv=true) LIMIT 1`, [entry.id])).rows[0];
  if (!product) return null;
  return entry.intent === 'item'
    ? `/tg/produkt/${encodeURIComponent(product.slug)}`
    : `/tg/kontakt?${new URLSearchParams({ produkt: product.id, slug: product.slug, name: product.name })}`;
}
