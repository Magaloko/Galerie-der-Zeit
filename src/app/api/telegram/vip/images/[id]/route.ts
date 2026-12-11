import { requireVipAdmin, requireVipCustomer } from "@/lib/vip/auth";
import { getVipImageKey } from "@/lib/db/vip";
import { readVipImage } from "@/lib/storage/vip-private";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
type Context = { params: Promise<{ id: string }> };

async function respond(context: Context, head: boolean) {
  try {
    const admin = await requireVipAdmin();
    if (!admin && !await requireVipCustomer()) return new Response(null, { status: 403, headers });
    const { id } = await context.params;
    if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return new Response(null, { status: 404, headers });
    const key = await getVipImageKey(id, !!admin);
    if (!key) return new Response(null, { status: 404, headers });
    const bytes = await readVipImage(key);
    return new Response(head ? null : new Uint8Array(bytes), {
      headers: { ...headers, "Content-Type": "image/webp", "Content-Length": String(bytes.length) },
    });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}

export async function GET(_request: Request, context: Context) { return respond(context, false); }
export async function HEAD(_request: Request, context: Context) { return respond(context, true); }
