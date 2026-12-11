import { NextRequest, NextResponse } from "next/server";
import { readFile, stat } from "fs/promises";
import { join, extname, normalize, sep } from "path";

export const dynamic = "force-dynamic";

const CONTENT_TYPES: Record<string, string> = {
  ".jpg":  "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png":  "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif":  "image/gif",
  ".mp4":  "video/mp4",
  ".webm": "video/webm",
  ".mov":  "video/quicktime",
  ".pdf":  "application/pdf",
};

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ pfad: string[] }> }
) {
  const { pfad } = await ctx.params;
  if (!pfad || pfad.length === 0) {
    return new NextResponse("Not found", { status: 404 });
  }

  const uploadDir = process.env.UPLOAD_DIR ?? join(/* turbopackIgnore: true */ process.cwd(), "public", "uploads");
  const relPath   = pfad.join("/");
  const absPath   = normalize(join(uploadDir, relPath));

  // Path-Traversal-Schutz: Ziel muss unter uploadDir liegen
  const normalizedRoot = normalize(uploadDir + sep);
  if (!absPath.startsWith(normalizedRoot) && absPath !== normalize(uploadDir)) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  try {
    const info = await stat(/* turbopackIgnore: true */ absPath);
    if (!info.isFile()) return new NextResponse("Not found", { status: 404 });

    const buffer = await readFile(/* turbopackIgnore: true */ absPath);
    const ext    = extname(absPath).toLowerCase();
    const type   = CONTENT_TYPES[ext] ?? "application/octet-stream";

    return new NextResponse(buffer as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type":   type,
        "Content-Length": String(info.size),
        "Cache-Control":  "public, max-age=31536000, immutable",
      },
    });
  } catch (err) {
    // Dev-Komfort: lokale Datei fehlt (Produktbilder liegen auf dem Prod-Volume,
    // nicht auf dem Entwickler-Rechner) → in DEVELOPMENT vom Live-Server proxien,
    // damit der Katalog lokal nicht leer ist. In Production NIE aktiv (Guard).
    // Override-/Abschalt-Basis via ENV DEV_UPLOADS_FALLBACK_URL.
    if (process.env.NODE_ENV !== "production") {
      const base = (process.env.DEV_UPLOADS_FALLBACK_URL ?? "https://galeriederzeit.com").replace(/\/+$/, "");
      if (base) {
        try {
          const upstream = await fetch(`${base}/uploads/${relPath}`);
          if (upstream.ok) {
            const buf  = Buffer.from(await upstream.arrayBuffer());
            const ext  = extname(absPath).toLowerCase();
            const type = CONTENT_TYPES[ext] ?? upstream.headers.get("content-type") ?? "application/octet-stream";
            return new NextResponse(buf as unknown as BodyInit, {
              status:  200,
              headers: { "Content-Type": type, "Cache-Control": "no-store" },
            });
          }
        } catch {
          /* Upstream/Netz-Fehler → unten regulär 404 */
        }
      }
    }

    // Server-Log: vollständige Details für Coolify-Volume-Mount-Debugging.
    // Public-Response: minimal — kein Pfad-/Dateiname-Leak (Recon-Schutz).
    const code = err && typeof err === "object" && "code" in err ? String((err as { code: unknown }).code) : "unknown";
    console.warn("[/api/uploads]", relPath, "→", code, "(uploadDir:", uploadDir, ")");
    return new NextResponse("Not found", {
      status:  404,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
