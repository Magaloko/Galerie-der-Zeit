import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { z } from "zod";
import { logProductView } from "@/lib/db/product-metrics";
import { getClientIp } from "@/lib/utils/rate-limit";
import { sameOriginMutation } from "@/lib/security/request-origin";
import { referrerSource } from "@/lib/visitor-tracking";

export const dynamic = "force-dynamic";

const ViewSchema = z.object({
  product_id: z.string().uuid(),
  session_id: z.string().max(200).optional().nullable(),
  source: z.enum(["website", "telegram", "instagram", "whatsapp", "other"]).optional(),
  referrer: z.string().max(1000).optional().nullable(),
});

function hashValue(value: string | null | undefined): string | null {
  if (!value) return null;
  const salt = process.env.TRACKING_HASH_SALT ?? process.env.NEXTAUTH_SECRET ?? "gdt-product-metrics";
  return createHash("sha256").update(`${salt}:${value}`).digest("hex");
}

export async function POST(req: NextRequest) {
  if (!sameOriginMutation(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (req.cookies.get("vm_consent_analytics")?.value !== "1") return NextResponse.json({ ok: true, logged: false });
  try {
    const body = await req.json();
    const parsed = ViewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "invalid_payload" }, { status: 422 });
    }

    const userAgent = req.headers.get("user-agent") ?? null;
    const ip = getClientIp(req);
    const sessionHash = hashValue(parsed.data.session_id ?? `${ip}:${userAgent ?? ""}`);

    const logged = await logProductView({
      produkt_id: parsed.data.product_id,
      session_hash: sessionHash,
      source: parsed.data.source ?? "website",
      referrer: referrerSource(parsed.data.referrer ?? ""),
      user_agent: userAgent,
      ip_hash: hashValue(ip),
    });

    return NextResponse.json({ ok: true, logged });
  } catch (err) {
    console.error("[product-views]", err);
    return NextResponse.json({ ok: false, error: "server_error" }, { status: 500 });
  }
}
