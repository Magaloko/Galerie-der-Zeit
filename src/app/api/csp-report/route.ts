import { NextResponse } from "next/server";

/* Empfänger für CSP-Verstoß-Reports (report-uri aus lib/security/csp.ts).
 * Solange die Policy als Report-Only läuft, sammeln wir hier, was eine
 * erzwingende CSP blockieren WÜRDE — ohne etwas zu brechen. Logging nur
 * (Coolify-Server-Logs); kein Auth (Browser posten anonym), keine Persistenz. */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface CspReportBody {
  "csp-report"?: {
    "document-uri"?: string;
    "violated-directive"?: string;
    "effective-directive"?: string;
    "blocked-uri"?: string;
    "source-file"?: string;
    "line-number"?: number;
  };
}

export async function POST(req: Request): Promise<NextResponse> {
  try {
    const body = (await req.json()) as CspReportBody;
    const r = body["csp-report"] ?? (body as Record<string, unknown>);
    // Kompakt loggen — nur die für die Whitelist-Pflege relevanten Felder.
    console.warn("[CSP-Report]", JSON.stringify({
      directive: r["effective-directive"] ?? r["violated-directive"],
      blocked:   r["blocked-uri"],
      document:  r["document-uri"],
      source:    r["source-file"],
      line:      r["line-number"],
    }));
  } catch {
    // Defekte/leere Reports still verwerfen — niemals 5xx zurückgeben.
  }
  // 204: Browser erwartet keine Antwort-Body.
  return new NextResponse(null, { status: 204 });
}
