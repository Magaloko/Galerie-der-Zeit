import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ query: vi.fn(), transaction: vi.fn(), start: vi.fn(), run: vi.fn(), items: vi.fn(), pdf: vi.fn(), send: vi.fn(), completion: vi.fn() }));
vi.mock("@/lib/db", () => ({ query: m.query, withTransaction: m.transaction }));
vi.mock("@/lib/content-agent/apify", () => ({ startResearchTask: m.start, getResearchRun: m.run, getResearchItems: m.items }));
vi.mock("@/lib/content-agent/report", () => ({ reportHtml: (_title: string, _body: string, layout: string) => `html-${layout}`, reportPdf: m.pdf }));
vi.mock("@/lib/telegram/client", () => ({ sendDocumentBytes: m.send }));
vi.mock("@/lib/ai/deepseek-client", () => ({ DEEPSEEK_MODEL: "test", getDeepseekClient: async () => ({ chat: { completions: { create: m.completion } } }) }));
import { processContentJob } from "@/lib/content-agent/worker";

const base = { id: "job", admin_id: "admin", topic: "Кольца", apify_run_id: "run", report_html: "html", pdf_mobile: Buffer.from("mobile"), pdf_landscape: Buffer.from("landscape") };
beforeEach(() => { vi.resetAllMocks(); vi.stubEnv("APIFY_TASK_ID", "task"); m.query.mockResolvedValue({ rows: [] }); });

it("starts one configured research task after persisting the starting state", async () => {
  m.query.mockResolvedValueOnce({ rows: [{ ...base, status: "queued" }] }); m.start.mockResolvedValue("run");
  expect(await processContentJob()).toBe("research_started");
  expect(m.query.mock.calls[1][0]).toContain("research_starting");
  expect(m.start).toHaveBeenCalledTimes(1);
});
it("builds two PDFs and atomically records recipients after successful research", async () => {
  m.query.mockResolvedValueOnce({ rows: [{ ...base, status: "research_running" }] });
  m.run.mockResolvedValue({ status: "SUCCEEDED", datasetId: "data" }); m.items.mockResolvedValue([{ url: "example" }]);
  m.completion.mockResolvedValue({ choices: [{ message: { content: "План" } }] }); m.pdf.mockResolvedValue(Buffer.from("%PDF-"));
  const client = { query: vi.fn() }; m.transaction.mockImplementation(async fn => fn(client));
  expect(await processContentJob()).toBe("ready");
  expect(m.pdf.mock.calls).toEqual([["Кольца", "План", "mobile"], ["Кольца", "План", "landscape"]]);
  expect(client.query).toHaveBeenCalledTimes(2);
});
it("sends each file to the selected admin and records uncertain failures without retry", async () => {
  m.query.mockResolvedValueOnce({ rows: [{ ...base, status: "ready" }] })
    .mockResolvedValueOnce({ rows: [{ access_token: "token" }] })
    .mockResolvedValueOnce({ rows: [{ admin_id: "admin", chat_id: 17, kind: "mobile" }, { admin_id: "admin", chat_id: 17, kind: "html" }] })
    .mockResolvedValueOnce({ rows: [{ admin_id: "admin" }] }).mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({ rows: [{ admin_id: "admin" }] });
  m.send.mockRejectedValueOnce(new Error("timeout")).mockResolvedValueOnce({});
  expect(await processContentJob()).toBe("delivery_processed");
  expect(m.send).toHaveBeenCalledTimes(2);
  expect(m.query.mock.calls.some(call => String(call[0]).includes("status='uncertain'"))).toBe(true);
  expect(m.query.mock.calls.some(call => String(call[0]).includes("status='sent'"))).toBe(true);
});
