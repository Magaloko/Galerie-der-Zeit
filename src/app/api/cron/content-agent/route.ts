import { NextRequest, NextResponse } from "next/server";
import { cronGuard } from "@/lib/auth/cron-guard";
import { processContentJob } from "@/lib/content-agent/worker";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
export async function GET(req: NextRequest) {
  const unauthorized = cronGuard(req);
  if (unauthorized) return unauthorized;
  try { return NextResponse.json({ status: await processContentJob() }); }
  catch { return NextResponse.json({ error: "content-agent-unavailable" }, { status: 503 }); }
}
