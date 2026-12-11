import sharp from "sharp";
import { contactPhotoError, MAX_CONTACT_PHOTOS, MAX_CONTACT_PHOTO_BYTES, MAX_STORED_PHOTO_BYTES } from "./photo-limits";

export class ContactPhotoError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function readLimitedBody(request: Request, maximum: number): Promise<Buffer> {
  if (Number(request.headers.get("Content-Length")) > maximum) throw new ContactPhotoError(413, "Фотографии слишком большие.");
  if (!request.body) return Buffer.alloc(0);
  const reader = request.body.getReader(), chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > maximum) { await reader.cancel(); throw new ContactPhotoError(413, "Фотографии слишком большие."); }
      chunks.push(part.value);
    }
  } finally { reader.releaseLock(); }
  return Buffer.concat(chunks);
}

export async function readContactBody(request: Request): Promise<{ payload: Record<string, unknown>; files: File[] }> {
  const contentType = request.headers.get("Content-Type") ?? "";
  const multipart = contentType.toLowerCase().startsWith("multipart/form-data");
  const input = await readLimitedBody(request, multipart ? MAX_CONTACT_PHOTOS * MAX_CONTACT_PHOTO_BYTES + 65536 : 65536);
  try {
    if (!multipart) {
      const payload = JSON.parse(input.toString("utf8"));
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error();
      return { payload, files: [] };
    }
    const form = await new Response(new Uint8Array(input), { headers: { "Content-Type": contentType } }).formData();
    const payload: Record<string, unknown> = {};
    const files: File[] = [];
    for (const [key, value] of form.entries()) {
      if (value instanceof File) {
        if (key !== "photos") throw new Error();
        files.push(value);
      } else {
        if (key === "photos" || Object.hasOwn(payload, key)) throw new Error();
        payload[key] = value;
      }
    }
    return { payload, files };
  } catch { throw new ContactPhotoError(400, "Не удалось прочитать сообщение. Попробуйте ещё раз."); }
}

export async function normalizeContactPhotos(files: File[]): Promise<Buffer[]> {
  const error = contactPhotoError(files);
  if (error) throw new ContactPhotoError(422, error);
  const photos: Buffer[] = [];
  for (const file of files) {
    try {
      const source = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 25000000, failOn: "warning" });
      const metadata = await source.metadata();
      if ({ "image/jpeg": "jpeg", "image/png": "png", "image/webp": "webp" }[file.type] !== metadata.format || (metadata.pages ?? 1) > 1) throw new Error();
      const image = await source.rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
      if (image.length > MAX_STORED_PHOTO_BYTES) throw new Error();
      photos.push(image);
    } catch { throw new ContactPhotoError(422, "Не удалось обработать фото. Выберите другое изображение JPEG, PNG или WebP."); }
  }
  return photos;
}
