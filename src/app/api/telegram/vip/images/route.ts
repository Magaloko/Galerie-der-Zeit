import { requireVipAdmin } from "@/lib/vip/auth";
import { addVipPreviewImage, isVipImageUnreferenced, VipImageConflict } from "@/lib/db/vip";
import { uploadVipImage, deleteVipImage } from "@/lib/storage/vip-private";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };
const error = (status: number) => Response.json({ error: "VIP image unavailable" }, { status, headers });

export async function POST(request: Request) {
  if (!await requireVipAdmin()) return error(403);
  let storedImage: { previewId: string; key: string } | undefined;
  try {
    // Reject an oversized declared body before parsing; validate the file again below.
    if (Number(request.headers.get("Content-Length")) > 21 * 1024 * 1024) return error(413);
    let form: FormData;
    try { form = await request.formData(); } catch { return error(400); }
    const previewId = form.get("previewId");
    const file = form.get("file");
    if (typeof previewId !== "string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(previewId)
        || !(file instanceof File) || !["image/jpeg", "image/png", "image/webp"].includes(file.type)
        || file.size === 0) return error(400);
    if (file.size > 20 * 1024 * 1024) return error(413);
    const input = Buffer.from(await file.arrayBuffer());
    const id = await addVipPreviewImage(previewId, async () => {
      const image = await uploadVipImage(previewId, input, file.type);
      storedImage = { previewId, key: image.key };
      return image;
    });
    return Response.json({ id }, { status: 201, headers });
  } catch (cause) {
    if (storedImage) {
      try {
        if (await isVipImageUnreferenced(storedImage.previewId, storedImage.key)) {
          await deleteVipImage(storedImage.key);
        }
      } catch { console.error("[VIP media] Private upload retained; cleanup could not be confirmed"); }
    }
    return error(cause instanceof VipImageConflict ? 409 : 503);
  }
}
