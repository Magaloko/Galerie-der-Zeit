import { query } from './index';
import { discoveryProductDto, publicPhotoUrl, type DiscoverSource } from '@/lib/discovery/model';

/** Fresh availability gate for the current swipe card; never selects private metadata. */
export async function discoveryGallery(slug: string) {
  const row = (await query<DiscoverSource & { photos: string[] }>(`SELECT
    p.id,p.slug,p.name,p.preis,p.waehrung,p.b2c_mode,p.zustand,p.era,
    k.name AS kategorie_name,p.meta->>'versandstandort' AS versandstandort,p.hauptbild_url,
    ARRAY(SELECT COALESCE(b.url_large,b.url) FROM sebo.produktbilder b WHERE b.produkt_id=p.id
      ORDER BY b.ist_hauptbild DESC,b.sortierung,b.erstellt_am,b.id) AS photos
    FROM sebo.produkte p LEFT JOIN sebo.kategorien k ON k.id=p.kategorie_id AND k.aktiv=true
    WHERE p.slug=$1 AND p.aktiv=true AND p.veroeffentlicht_am IS NOT NULL
      AND p.b2c_mode IN ('visible','teaser') AND p.verkauft=false AND p.lagerbestand>0
      AND (p.reserviert_bis IS NULL OR p.reserviert_bis<=now())
      AND (p.kategorie_id IS NULL OR k.id IS NOT NULL)`, [slug])).rows[0];
  if (!row) return null;
  const images = [...new Set((row.photos?.length ? row.photos : [row.hauptbild_url]).filter(publicPhotoUrl))];
  return { product: discoveryProductDto({ ...row, hauptbild_url: images[0] ?? null }), images };
}
