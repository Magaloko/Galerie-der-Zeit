import { afterEach, describe, expect, it, vi } from "vitest";
import { reportHtml } from "@/lib/content-agent/report";
import { getResearchItems, getResearchRun, startResearchTask } from "@/lib/content-agent/apify";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
describe("content reports", () => {
  it("escapes untrusted content and produces distinct print layouts", () => {
    const html = reportHtml("<img src=x>", "<script>alert(1)</script>", "mobile");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("A5 portrait");
    expect(reportHtml("Plan", "Text", "landscape")).toContain("A4 landscape");
  });
  it("rejects path manipulation before contacting Apify", async () => {
    vi.stubEnv("APIFY_TOKEN", "secret");
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    await expect(getResearchItems("../private")).rejects.toThrow("Invalid Apify identifier");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("authenticates a task, then fetches its run and bounded dataset", async () => {
    vi.stubEnv("APIFY_TOKEN", "secret");
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ data: { id: "run1" } }))
      .mockResolvedValueOnce(Response.json({ data: { status: "SUCCEEDED", defaultDatasetId: "data1" } }))
      .mockResolvedValueOnce(Response.json([{ url: "https://example.org" }]));
    vi.stubGlobal("fetch", fetcher);
    expect(await startResearchTask("task1")).toBe("run1");
    expect(await getResearchRun("run1")).toEqual({ status: "SUCCEEDED", datasetId: "data1" });
    expect(await getResearchItems("data1")).toHaveLength(1);
    expect(fetcher.mock.calls[0][1].headers.Authorization).toBe("Bearer secret");
    expect(fetcher.mock.calls[2][0]).toContain("limit=100");
  });
});
