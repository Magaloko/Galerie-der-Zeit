import type { Metadata } from "next";

/** Use existing product facts; never generate provenance, materials or guarantees. */
export function productMetadata(input: { slug: string; name: string; title?: string | null; description?: string | null; image?: string | null }): Metadata {
  const name = input.name.trim();
  // A pasted caption can contain an old standalone price. The live offer is authoritative.
  const summary = (input.description ?? "").split(/\r?\n/)
    .filter(line => !/^\s*[\d\s.,]+\s*(?:€|₸|\$|EUR|KZT|USD)\s*$/i.test(line))
    .join(" ").replace(/\s+/g, " ").trim();
  const description = summary || `${name}. Фотографии, актуальная цена и доступные сведения о предмете. Онлайн-заказ с доставкой в Казахстан.`;
  const title = input.title?.trim() || name;
  const url = `/katalog/${input.slug}`;
  return {
    title, description, alternates: { canonical: url },
    openGraph: { type: "website", title: name, description, url, ...(input.image && { images: [{ url: input.image, alt: name }] }) },
    twitter: { card: "summary_large_image", title: name, description, ...(input.image && { images: [input.image] }) },
  };
}
