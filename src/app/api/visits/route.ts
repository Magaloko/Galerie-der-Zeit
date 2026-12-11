import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth/config";
import { eventLoggen } from "@/lib/db/crm";
import { analyticsPath, referrerSource } from "@/lib/visitor-tracking";
import { sameOriginMutation } from "@/lib/security/request-origin";
import { getClientIp, rateLimitPruefen, tooManyRequestsResponse } from "@/lib/utils/rate-limit";
import { loadBotTokenForAuth, verifyInitData } from "@/lib/telegram/webapp-auth";
import { resolveTelegramIdentity } from "@/lib/telegram/role-resolver";

export const dynamic = "force-dynamic";

const schema = z.object({
  path: z.string().min(1).max(500),
  visitor_id: z.string().uuid(),
  session_id: z.string().uuid(),
  source: z.string().max(1000).optional(),
  initData: z.string().max(12000).optional(),
}).strict();

export async function POST(req: NextRequest) {
  if (!sameOriginMutation(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (req.cookies.get("vm_consent_analytics")?.value !== "1") return NextResponse.json({ tracked: false });
  const limit = rateLimitPruefen(`visits:${getClientIp(req)}`, 100, 60_000);
  if (!limit.erlaubt) return tooManyRequestsResponse(limit);
  if (Number(req.headers.get("content-length")) > 16000) return NextResponse.json({ error: "too_large" }, { status: 413 });
  let input;
  try { input = schema.safeParse(await req.json()); }
  catch { return NextResponse.json({ error: "invalid_json" }, { status: 400 }); }
  if (!input.success) return NextResponse.json({ error: "invalid_visit" }, { status: 400 });
  const path = analyticsPath(input.data.path);
  if (!path) return NextResponse.json({ tracked: false });
  const telegram = path === "/tg" || path.startsWith("/tg/");
  try {
    let customerId: string | undefined;
    let verifiedTelegram: Record<string, string> = {};
    if (telegram) {
      // Verify the current account, including guests: a shared/stale session cookie
      // alone cannot establish who is currently viewing a Telegram Mini App.
      const token = await loadBotTokenForAuth();
      const valid = token && input.data.initData ? verifyInitData(input.data.initData, token) : null;
      if (!valid) return NextResponse.json({ tracked: false }, { status: 401 });
      const identity = await resolveTelegramIdentity(valid.user.id, { throwOnError: true });
      if (identity.role === "admin") return NextResponse.json({ tracked: false });
      customerId = identity.customer?.id;
      verifiedTelegram = {
        telegram_id: String(valid.user.id),
        ...(typeof valid.user.username === "string" ? { telegram_username: valid.user.username.slice(0, 64) } : {}),
        ...(typeof valid.user.first_name === "string" ? { telegram_name: valid.user.first_name.slice(0, 100) } : {}),
      };
    } else {
      const session = await auth();
      if (session?.user && session.user.role !== "customer") return NextResponse.json({ tracked: false });
      customerId = session?.user?.id;
    }
    await eventLoggen({
      customer_id: customerId,
      typ: "page_viewed",
      quelle: telegram ? "telegram" : "shop",
      daten: {
        path, visitor_id: input.data.visitor_id, session_id: input.data.session_id,
        source: referrerSource(input.data.source ?? ""),
        ...verifiedTelegram,
      },
    });
    return NextResponse.json({ tracked: true });
  } catch {
    console.error("[visits] recording unavailable");
    return NextResponse.json({ tracked: false }, { status: 503 });
  }
}
