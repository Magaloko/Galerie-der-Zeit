import { requireVipAdmin } from "@/lib/vip/auth";
import { requireAdminSession } from "@/lib/auth/config";
import { query } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const deny = () => new Response(null, { status: 404, headers });
  const { id } = await params;
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return deny();
  let admin = await requireVipAdmin();
  if (!admin) {
    const session = await requireAdminSession();
    if (session?.user?.id) {
      admin = (await query<{ id: string }>("SELECT id FROM sebo.benutzer WHERE id=$1 AND aktiv=true AND rolle IN ('admin','superadmin')", [session.user.id])).rows[0] ?? null;
    }
  }
  if (!admin) return deny();
  const result = await query<{ image_data: Buffer }>("SELECT image_data FROM sebo.lead_photos WHERE id=$1", [id]);
  if (!result.rows[0]) return deny();
  return new Response(new Uint8Array(result.rows[0].image_data), { headers: { ...headers, "Content-Type": "image/webp", "Content-Disposition": 'inline; filename="reference.webp"' } });
}
