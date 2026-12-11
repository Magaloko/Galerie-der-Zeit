import type { MetadataRoute } from "next";

/* ──────────────────────────────────────────────────────────────────────────
 * Web App Manifest → macht das Web zur installierbaren PWA
 * („Zum Startbildschirm hinzufügen" / Chrome-Install-Prompt).
 *
 * Wird von Next.js unter /manifest.webmanifest ausgeliefert. Icons aus
 * public/icons/ (generiert via `npm run gen:icons`). Farben = Marken-Cobalt.
 *
 * HAUPTVERSION = SHOP für Kunden: start_url zeigt auf "/" (Startseite). Die
 * installierte App öffnet also den Laden. scope bleibt "/", damit von dort
 * alle Shop-Seiten (Katalog, Warenkorb, Konto) erreichbar sind.
 * Der Admin/Operator nutzt die Verwaltung unter /app im Browser bzw. als
 * eigenes Lesezeichen/Home-Verknüpfung (BEWUSST nicht im Kunden-Manifest —
 * sonst würde die installierte App jeden in die Verwaltung schicken).
 * ────────────────────────────────────────────────────────────────────────── */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name:             "Galerie der Zeit",
    short_name:       "Galerie",
    description:      "Curated European vintage jewelry, watches, and antiques. Shipped worldwide from Vienna.",
    lang:             "en",
    start_url:        "/",
    scope:            "/",
    display:          "standalone",
    orientation:      "portrait-primary",
    background_color: "#1B2566",
    theme_color:      "#1B2566",
    categories:       ["shopping", "lifestyle"],
    icons: [
      { src: "/icons/icon-192.png",     sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png",     sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Catalog",   url: "/katalog",     icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Cart",      url: "/warenkorb",   icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Wishlist",  url: "/wunschliste", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
