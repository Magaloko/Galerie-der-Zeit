import type { MetadataRoute } from "next";
import { query } from "@/lib/db";
import { alleKategorien } from "@/lib/db/kategorien";
import { getSiteUrl } from "@/lib/site-url";

// Product visibility changes must not leave private URLs in a route cache.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const BASE_URL = getSiteUrl();
  // Statische Seiten
  const statisch: MetadataRoute.Sitemap = [
    { url: `${BASE_URL}/`,             changeFrequency: "weekly",  priority: 1.0 },
    { url: `${BASE_URL}/katalog`,      changeFrequency: "daily",   priority: 0.9 },
    { url: `${BASE_URL}/about`,        changeFrequency: "monthly", priority: 0.5 },
    { url: `${BASE_URL}/kontakt`,      changeFrequency: "monthly", priority: 0.5 },
    { url: `${BASE_URL}/links`,        changeFrequency: "monthly", priority: 0.5 },
    { url: `${BASE_URL}/dostavka`,     changeFrequency: "monthly", priority: 0.5 },
    { url: `${BASE_URL}/journal`,      changeFrequency: "weekly",  priority: 0.6 },
    { url: `${BASE_URL}/instagram`,    changeFrequency: "weekly",  priority: 0.5 },
    { url: `${BASE_URL}/quiz`,         changeFrequency: "monthly", priority: 0.4 },
  ];

  // Dynamische Routen aus DB (Best-Effort: Fehler ignorieren)
  let produkte: { slug: string; aktualisiert_am: string }[] = [];
  let kategorien: { slug: string }[] = [];
  let journalPosts: { slug: string; aktualisiert_am: string; veroeffentlicht_am: string | null }[] = [];
  let brands: { slug: string; aktualisiert_am: string }[] = [];
  let landingPages: { slug: string; aktualisiert_am: string }[] = [];

  try {
    const pRes = await query<{ slug: string; aktualisiert_am: string }>(
      `SELECT slug, aktualisiert_am FROM sebo.produkte
       WHERE veroeffentlicht_am IS NOT NULL
         AND aktiv = true
         AND b2c_mode != 'hidden'
         AND verkauft = false
         AND lagerbestand > 0
       ORDER BY aktualisiert_am DESC
       LIMIT 5000`
    );
    produkte = pRes.rows;
  } catch (err) {
    console.warn("[sitemap] Produkte konnten nicht geladen werden:", err);
  }

  try {
    kategorien = (await alleKategorien()).filter(k => (k.anzahl ?? 0) > 0);
  } catch (err) {
    console.warn("[sitemap] Kategorien konnten nicht geladen werden:", err);
  }

  try {
    const jRes = await query<{ slug: string; aktualisiert_am: string; veroeffentlicht_am: string | null }>(
      `SELECT slug, aktualisiert_am, veroeffentlicht_am
       FROM sebo.journal_posts
       WHERE veroeffentlicht = true
         AND veroeffentlicht_am <= now()
       ORDER BY veroeffentlicht_am DESC
       LIMIT 1000`
    );
    journalPosts = jRes.rows;
  } catch (err) {
    console.warn("[sitemap] Journal-Posts konnten nicht geladen werden:", err);
  }

  try {
    const bRes = await query<{ slug: string; aktualisiert_am: string }>(
      `SELECT slug, aktualisiert_am
       FROM sebo.brands
       WHERE aktiv = true
       ORDER BY sortierung, name
       LIMIT 1000`
    );
    brands = bRes.rows;
  } catch (err) {
    console.warn("[sitemap] Brands konnten nicht geladen werden:", err);
  }

  try {
    const lRes = await query<{ slug: string; aktualisiert_am: string }>(
      `SELECT slug, aktualisiert_am
       FROM sebo.landing_pages
       WHERE status = 'veroeffentlicht'
         AND ist_startseite = false
       ORDER BY aktualisiert_am DESC
       LIMIT 1000`
    );
    landingPages = lRes.rows;
  } catch (err) {
    console.warn("[sitemap] Landing-Pages konnten nicht geladen werden:", err);
  }

  const dynamischeProdukte: MetadataRoute.Sitemap = produkte.map(p => ({
    url:             `${BASE_URL}/katalog/${p.slug}`,
    lastModified:    new Date(p.aktualisiert_am),
    changeFrequency: "weekly",
    priority:        0.7,
  }));

  const dynamischeKategorien: MetadataRoute.Sitemap = kategorien.map(k => ({
    url:             `${BASE_URL}/kategorien/${k.slug}`,
    changeFrequency: "weekly",
    priority:        0.6,
  }));

  const dynamischeJournalPosts: MetadataRoute.Sitemap = journalPosts.map(p => ({
    url:             `${BASE_URL}/journal/${p.slug}`,
    lastModified:    new Date(p.aktualisiert_am ?? p.veroeffentlicht_am ?? Date.now()),
    changeFrequency: "monthly",
    priority:        0.5,
  }));

  const dynamischeBrands: MetadataRoute.Sitemap = brands.map(b => ({
    url:             `${BASE_URL}/brand/${b.slug}`,
    lastModified:    new Date(b.aktualisiert_am),
    changeFrequency: "weekly",
    priority:        0.5,
  }));

  const dynamischeLandingPages: MetadataRoute.Sitemap = landingPages.map(p => ({
    url:             `${BASE_URL}/lp/${p.slug}`,
    lastModified:    new Date(p.aktualisiert_am),
    changeFrequency: "monthly",
    priority:        0.4,
  }));

  return [
    ...statisch,
    ...dynamischeKategorien,
    ...dynamischeProdukte,
    ...dynamischeJournalPosts,
    ...dynamischeBrands,
    ...dynamischeLandingPages,
  ];
}
