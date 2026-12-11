import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ admin: vi.fn(), customer: vi.fn(), query: vi.fn(), transaction: vi.fn(), upload: vi.fn(), read: vi.fn(), remove: vi.fn() }));
vi.mock("@/lib/vip/auth", () => ({ requireVipAdmin: mocks.admin, requireVipCustomer: mocks.customer }));
vi.mock("@/lib/db/index", () => ({ query: mocks.query, withTransaction: mocks.transaction }));
vi.mock("@/lib/storage/vip-private", () => ({ uploadVipImage: mocks.upload, readVipImage: mocks.read, deleteVipImage: mocks.remove }));
import { POST } from "./route";
import { GET, HEAD } from "./[id]/route";
const id = "11111111-1111-4111-8111-111111111111";
const key = `vip/${id}/${id}.webp`;
const context = { params: Promise.resolve({ id }) };
const request = () => new Request(`https://app.test/api/telegram/vip/images/${id}?key=evil`);
function uploadRequest() {
  const body = new FormData(); body.set("previewId", id); body.set("file", new File(["image"], "source.jpg", { type: "image/jpeg" }));
  return new Request("https://app.test/api/telegram/vip/images", { method: "POST", body });
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.admin.mockResolvedValue(null); mocks.customer.mockResolvedValue(null);
  mocks.transaction.mockImplementation(async (fn) => fn({ query: mocks.query }));
  mocks.upload.mockResolvedValue({ key, contentType: "image/webp", size: 3 });
  mocks.read.mockResolvedValue(new Uint8Array([1, 2, 3]));
  mocks.remove.mockResolvedValue(undefined);
});
it.each(["guest", "revoked VIP", "ordinary customer"])("denies %s before DB or storage access", async () => {
  expect((await GET(request(), context)).status).toBe(403);
  expect((await HEAD(request(), context)).status).toBe(403);
  expect((await POST(uploadRequest())).status).toBe(403);
  expect(mocks.query).not.toHaveBeenCalled(); expect(mocks.read).not.toHaveBeenCalled(); expect(mocks.upload).not.toHaveBeenCalled();
});
it.each(["draft", "withdrawn"])("denies customer bytes for %s cards", async (status) => {
  mocks.customer.mockResolvedValue({ id });
  mocks.query.mockResolvedValue({ rows: [{ object_key: key, status, sourcing_status: null }] });
  expect((await GET(request(), context)).status).toBe(404);
  expect(mocks.read).not.toHaveBeenCalled();
});
it.each(["rejected", "purchased", "received"])("denies customer bytes for sourcing status %s", async (sourcing_status) => {
  mocks.customer.mockResolvedValue({ id });
  mocks.query.mockResolvedValue({ rows: [{ object_key: key, status: "visible", sourcing_status }] });
  expect((await GET(request(), context)).status).toBe(404);
  expect(mocks.read).not.toHaveBeenCalled();
});
it.each(["customer", "admin"] as const)("serves authorized %s bytes by image ID with no-store", async (role) => {
  mocks[role].mockResolvedValue({ id });
  mocks.query.mockResolvedValue({ rows: [{ object_key: key, status: role === "admin" ? "draft" : "visible", sourcing_status: null }] });
  const response = await GET(request(), context);
  expect(response.status).toBe(200);
  expect(response.headers.get("Content-Type")).toBe("image/webp");
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  expect(mocks.read).toHaveBeenCalledWith(key);
  expect(mocks.query.mock.calls[0][1]).toEqual([id]);
  expect((await HEAD(request(), context)).body).toBeNull();
});
it("fails closed for DB errors without leaking details", async () => {
  mocks.customer.mockResolvedValue({ id }); mocks.query.mockRejectedValue(new Error("secret SQL"));
  const response = await GET(request(), context);
  expect(response.status).toBe(503); expect(await response.text()).not.toContain("secret"); expect(mocks.read).not.toHaveBeenCalled();
});
it("rejects an eleventh image under preview lock before upload", async () => {
  mocks.admin.mockResolvedValue({ id });
  mocks.query.mockResolvedValueOnce({ rows: [{ id }] }).mockResolvedValueOnce({ rows: [{ count: 10, next_order: 10 }] });
  expect((await POST(uploadRequest())).status).toBe(409); expect(mocks.upload).not.toHaveBeenCalled();
});
it("stores first, demotes visible cards, inserts the row, and exposes only the image ID", async () => {
  mocks.admin.mockResolvedValue({ id });
  mocks.query.mockResolvedValueOnce({ rows: [{ id }] }).mockResolvedValueOnce({ rows: [{ count: 0, next_order: 0 }] })
    .mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [{ id }] });
  const response = await POST(uploadRequest());
  expect(response.status).toBe(201); expect(await response.json()).toEqual({ id });
  expect(mocks.query.mock.calls[0][0]).toContain("FOR UPDATE");
  expect(mocks.query.mock.calls[2][0]).toContain("status = 'draft'");
  expect(mocks.upload.mock.invocationCallOrder[0]).toBeLessThan(mocks.query.mock.invocationCallOrder[3]);
});
it("deletes an uploaded object only after a locked DB check proves rollback", async () => {
  mocks.admin.mockResolvedValue({ id });
  mocks.query.mockResolvedValueOnce({ rows: [{ id }] }).mockResolvedValueOnce({ rows: [{ count: 0, next_order: 0 }] })
    .mockResolvedValueOnce({ rows: [] }).mockRejectedValueOnce(new Error("DB secret"))
    .mockResolvedValueOnce({ rows: [{ id }] }).mockResolvedValueOnce({ rows: [] });
  expect((await POST(uploadRequest())).status).toBe(503); expect(mocks.remove).toHaveBeenCalledWith(key);
  expect(mocks.query.mock.calls[4][0]).toContain("FOR UPDATE");
  expect(mocks.query.mock.calls[5][1]).toEqual([key]);
  expect(mocks.query.mock.invocationCallOrder[5]).toBeLessThan(mocks.remove.mock.invocationCallOrder[0]);
});
it("retains an uploaded object when durable COMMIT reports a connection error", async () => {
  mocks.admin.mockResolvedValue({ id });
  mocks.query.mockResolvedValueOnce({ rows: [{ id }] }).mockResolvedValueOnce({ rows: [{ count: 0, next_order: 0 }] })
    .mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [{ id }] })
    .mockResolvedValueOnce({ rows: [{ id }] }).mockResolvedValueOnce({ rows: [{ id }] });
  mocks.transaction.mockImplementationOnce(async (fn) => {
    await fn({ query: mocks.query });
    throw new Error("COMMIT succeeded, connection lost before acknowledgement");
  });
  expect((await POST(uploadRequest())).status).toBe(503);
  expect(mocks.remove).not.toHaveBeenCalled();
  expect(mocks.query.mock.calls[4][0]).toContain("FOR UPDATE");
  expect(mocks.query.mock.calls[5][1]).toEqual([key]);
});
it("retains private bytes when the post-error DB check is unavailable", async () => {
  mocks.admin.mockResolvedValue({ id });
  mocks.query.mockResolvedValueOnce({ rows: [{ id }] }).mockResolvedValueOnce({ rows: [{ count: 0, next_order: 0 }] })
    .mockResolvedValueOnce({ rows: [] }).mockRejectedValueOnce(new Error("DB unavailable"))
    .mockRejectedValueOnce(new Error("DB still unavailable"));
  expect((await POST(uploadRequest())).status).toBe(503);
  expect(mocks.remove).not.toHaveBeenCalled();
});
