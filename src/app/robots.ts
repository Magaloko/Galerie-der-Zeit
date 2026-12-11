import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  const BASE_URL = getSiteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow:     ["/", "/katalog", "/kategorien", "/about", "/kontakt"],
        disallow:  [
          "/admin",       // Admin-Bereich
          "/admin/*",
          "/app",         // Operator-App
          "/app/*",
          "/api/*",       // alle API-Routen
          "/login",
          "/affiliate",   // Partner-Bereich
          "/affiliate/*",
          "/kunde",       // Kunden-Dashboard (session-spezifisch)
          "/kunde/*",
          "/monitoring",  // interne Monitoring-Routen
          "/monitoring/*",
          "/tg",          // Telegram-Web-App
          "/tg/*",
          "/wunschliste", // session-spezifisch
        ],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
    host:    BASE_URL,
  };
}
