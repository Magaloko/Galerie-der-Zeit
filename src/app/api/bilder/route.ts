import { NextRequest, NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth/config";
import { bildVerarbeiten } from "@/lib/storage/upload";
import { bildEinfuegen, bilderFuerProdukt } from "@/lib/db/bilder";
import { rateLimitPruefen, getClientIp, tooManyRequestsResponse } from "@/lib/utils/rate-limit";
import { revalidatePublicCatalogCache } from '@/lib/cache/public-catalog';
import { synchronizeProductChannel } from '@/lib/telegram/product-channel-sync';

export const dynamic    = "force-dynamic";
export const maxDuration = 60;   // Sharp-Processing kann bei großen iPhone-Fotos 10-20s brauchen

// ---------------------------------------------------------------------------
// POST /api/bilder  – Bild hochladen (nur Admin)
//
// Pipeline:
//   1. Validierung (Mime + Größe)
//   2. sharp: EXIF-rotate, EXIF-strip, Compress Original
//   3. sharp: 3 WebP-Varianten generieren (thumb 400, medium 800, large 1600)
//   4. Alle 4 Dateien → UPLOAD_DIR
//   5. DB-Insert mit allen URLs + Dimensionen + Format
//
// Response: vollständiges Produktbild-Objekt mit url + url_thumb/medium/large
// ---------------------------------------------------------------------------
export async function POST(req: NextRequest) {
  const session = await requireAdminSession();
  if (!session) return NextResponse.json({ error: "Нет прав" }, { status: 403 });

  // Rate-Limit: 60 Uploads/Stunde/Admin
  const ip = getClientIp(req);
  const rl = rateLimitPruefen(`upload:${session.user.id}:${ip}`, 60, 60 * 60 * 1000);
  if (!rl.erlaubt) return tooManyRequestsResponse(rl);

  try {
    const formData  = await req.formData();
    const file      = formData.get("datei") as File | null;
    const produktId = formData.get("produkt_id") as string | null;
    const altText   = formData.get("alt_text") as string | null;

    if (!file || !produktId) {
      return NextResponse.json(
        { error: "datei und produkt_id sind erforderlich" },
        { status: 400 },
      );
    }

    // Prüfen ob das erste Bild (→ wird Hauptbild)
    const vorhandene   = await bilderFuerProdukt(produktId);
    const istHauptbild = vorhandene.length === 0;

    // Volle Pipeline: Original komprimieren + 3 WebP-Varianten
    const upload = await bildVerarbeiten(file);

    // In DB eintragen
    const bild = await bildEinfuegen({
      produkt_id:    produktId,
      url:           upload.url,
      url_thumb:     upload.url_thumb,
      url_medium:    upload.url_medium,
      url_large:     upload.url_large,
      format:        upload.format,
      alt_text:      altText ?? undefined,
      ist_hauptbild: istHauptbild,
      dateigroesse:  upload.dateigroesse,
      breite:        upload.breite,
      hoehe:         upload.hoehe,
      sha256:        upload.sha256,
    });

    revalidatePublicCatalogCache();
    const channel = await synchronizeProductChannel(produktId, false);
    return NextResponse.json({ ...bild, ...(!channel.ok ? { warning: channel.error } : {}) }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Upload fehlgeschlagen";
    console.error("[API POST /bilder]", err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
