import { randomUUID } from "node:crypto";
import sharp from "sharp";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY = /^vip\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/i;

function storage() {
  const url = process.env.SUPABASE_URL;
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = process.env.SUPABASE_VIP_BUCKET;
  if (!url || !secret || bucket !== "vip-previews") throw new Error("Private media storage unavailable");
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("Private media storage unavailable");
  }
  return { base: `${url.replace(/\/$/, "")}/storage/v1`, bucket,
    headers: { Authorization: `Bearer ${secret}`, apikey: secret } };
}

export async function uploadVipImage(previewId: string, input: Buffer, mime: string): Promise<{ key: string; contentType: "image/webp"; size: number }> {
  const config = storage();
  if (!UUID.test(previewId) || !["image/jpeg", "image/png", "image/webp"].includes(mime)
      || input.length === 0 || input.length > 20 * 1024 * 1024) throw new Error("Invalid VIP image");
  const bucket = await fetch(`${config.base}/bucket/${config.bucket}`, {
    headers: config.headers, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000),
  });
  if (!bucket.ok) throw new Error("Private media storage unavailable");
  const details = await bucket.json();
  if (details.id !== config.bucket || details.public !== false) throw new Error("Private media storage unavailable");
  const source = sharp(input);
  const metadata = await source.metadata();
  if (!["jpeg", "png", "webp"].includes(metadata.format ?? "")) throw new Error("Invalid VIP image");
  const encoded = await source.rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 }).toBuffer();
  const key = `vip/${previewId}/${randomUUID()}.webp`;
  const response = await fetch(`${config.base}/object/${config.bucket}/${key}`, {
    method: "POST", headers: { ...config.headers, "Content-Type": "image/webp", "x-upsert": "false" },
    body: new Uint8Array(encoded), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error("Private image upload failed");
  return { key, contentType: "image/webp", size: encoded.length };
}

async function objectRequest(key: string, method: "GET" | "DELETE") {
  const config = storage();
  if (!KEY.test(key)) throw new Error("Invalid VIP image key");
  const response = await fetch(`${config.base}/object/${config.bucket}${method === "GET" ? `/${key}` : ""}`, {
    method, headers: { ...config.headers, "Content-Type": "application/json" },
    ...(method === "DELETE" ? { body: JSON.stringify({ prefixes: [key] }) } : {}),
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error("Private image storage failed");
  return response;
}

export async function readVipImage(key: string): Promise<Uint8Array> {
  return new Uint8Array(await (await objectRequest(key, "GET")).arrayBuffer());
}

export async function deleteVipImage(key: string): Promise<void> {
  await objectRequest(key, "DELETE");
}
