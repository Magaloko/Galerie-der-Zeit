import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { activeDataProcessors, recordConsent } from "@/lib/privacy/consent";
import { KZ_PRIVACY_POLICY_VERSION } from "@/lib/privacy/policy";
import { getClientIp, rateLimitAsync, tooManyRequestsResponse } from "@/lib/utils/rate-limit";

export const dynamic = "force-dynamic";

const Body = z.object({
  decision_id: z.string().uuid(),
  evidence_id: z.string().uuid(),
  policy_version: z.literal(KZ_PRIVACY_POLICY_VERSION),
  preferences: z.object({
    affiliate: z.boolean(),
    analytics: z.boolean(),
    external_media: z.boolean(),
  }),
});

export async function POST(req: NextRequest) {
  const clientIp = getClientIp(req);
  const rl = await rateLimitAsync(`privacy-consent:${clientIp}`, 30, 60 * 60 * 1000);
  if (!rl.erlaubt) return tooManyRequestsResponse(rl);

  const body = await req.json().catch(() => null);
  const parsed = Body.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid consent" }, { status: 422 });
  }

  const mediaProcessors = parsed.data.preferences.external_media
    ? ["Meta Platforms, Inc.", "Google LLC (YouTube)", "Vimeo.com, Inc."]
    : [];

  await recordConsent({
    decisionId: parsed.data.decision_id,
    subjectType: "browser_visitor",
    evidenceId: parsed.data.evidence_id,
    purpose: "cookie_preferences",
    dataCategories: ["cookie preferences", "pseudonymous browser identifier"],
    thirdParties: [...activeDataProcessors(), ...mediaProcessors],
    transferDestinations: mediaProcessors.length > 0 ? ["United States and provider locations"] : [],
    source: "cookie_banner",
    headers: req.headers,
    metadata: { preferences: parsed.data.preferences },
  });

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
