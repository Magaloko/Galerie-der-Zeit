import { afterEach, beforeEach, expect, it, vi } from "vitest";
import sharp from "sharp";
import { uploadVipImage, readVipImage, deleteVipImage } from "@/lib/storage/vip-private";

const id = "11111111-1111-4111-8111-111111111111";
const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", "https://storage.example.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "secret");
  vi.stubEnv("SUPABASE_VIP_BUCKET", "vip-previews");
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset().mockResolvedValue(new Response("{}"));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it.each(["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_VIP_BUCKET"])("fails closed without %s", async (name) => {
  vi.stubEnv(name, "");
  await expect(uploadVipImage(id, Buffer.from("x"), "image/jpeg")).rejects.toThrow();
  await expect(readVipImage(`vip/${id}/${id}.webp`)).rejects.toThrow();
  expect(fetchMock).not.toHaveBeenCalled();
});
it.each(["image/svg+xml", "text/plain", "image/gif"])("rejects unsupported MIME %s", async (mime) => {
  await expect(uploadVipImage(id, Buffer.from("x"), mime)).rejects.toThrow();
  expect(fetchMock).not.toHaveBeenCalled();
});
it("rejects more than 20 MB before storage", async () => {
  await expect(uploadVipImage(id, Buffer.alloc(20 * 1024 * 1024 + 1), "image/jpeg")).rejects.toThrow();
  expect(fetchMock).not.toHaveBeenCalled();
});
it.each([true, undefined])("rejects buckets without explicit private status (%s)", async (isPublic) => {
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: "vip-previews", public: isPublic })));
  await expect(uploadVipImage(id, Buffer.from("x"), "image/jpeg")).rejects.toThrow();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
it("rejects missing buckets", async () => {
  fetchMock.mockResolvedValue(new Response("", { status: 404 }));
  await expect(uploadVipImage(id, Buffer.from("x"), "image/jpeg")).rejects.toThrow();
});
it("strips EXIF and resizes the real uploaded WebP without exposing a URL", async () => {
  const input = await sharp({ create: { width: 1800, height: 900, channels: 3, background: "red" } })
    .jpeg().withExif({ IFD0: { Copyright: "private source" } }).toBuffer();
  expect((await sharp(input).metadata()).exif).toBeDefined();
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ id: "vip-previews", public: false })))
    .mockResolvedValueOnce(new Response("{}"));
  const result = await uploadVipImage(id, input, "image/jpeg");
  expect(Object.keys(result).sort()).toEqual(["contentType", "key", "size"]);
  expect(result.key).toMatch(/^vip\/[\da-f-]+\/[\da-f-]+\.webp$/);
  const [url, options] = fetchMock.mock.calls[1];
  expect(url).toBe(`https://storage.example.test/storage/v1/object/vip-previews/${result.key}`);
  expect(options.headers.Authorization).toBe("Bearer secret");
  expect(options.redirect).toBe("error");
  const metadata = await sharp(options.body).metadata();
  expect(metadata).toMatchObject({ format: "webp", width: 1600, height: 800 });
  expect(metadata.exif).toBeUndefined();
});
it("reads and deletes through authenticated private endpoints", async () => {
  fetchMock.mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3])));
  const key = `vip/${id}/${id}.webp`;
  expect(await readVipImage(key)).toEqual(new Uint8Array([1, 2, 3]));
  await deleteVipImage(key);
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([`https://storage.example.test/storage/v1/object/vip-previews/${key}`, "https://storage.example.test/storage/v1/object/vip-previews"]);
  expect(fetchMock.mock.calls[1][1].method).toBe("DELETE");
  expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ prefixes: [key] });
});
it.each(["../public/x", "https://evil.test/x", "vip/../x"])("rejects invalid stored key %s", async (key) => {
  await expect(readVipImage(key)).rejects.toThrow();
  expect(fetchMock).not.toHaveBeenCalled();
});
