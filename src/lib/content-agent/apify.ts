/** Apify credentials are kept server-side. Calling a task may incur costs. */
const BASE = "https://api.apify.com/v2";
const ID = /^[A-Za-z0-9_-]{1,80}$/;

async function apifyRequest(path: string, options: RequestInit = {}): Promise<unknown> {
  const token = process.env.APIFY_TOKEN;
  if (!token) throw new Error("APIFY_TOKEN is not configured");
  const response = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, ...options.headers },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Apify request failed (HTTP ${response.status})`);
  return response.json();
}

function validId(value: string): string {
  if (!ID.test(value)) throw new Error("Invalid Apify identifier");
  return value;
}

/** Explicitly starts one preconfigured task; never retried automatically. */
export async function startResearchTask(taskId: string): Promise<string> {
  const result = await apifyRequest(`/actor-tasks/${validId(taskId)}/runs`, { method: "POST" }) as { data?: { id?: unknown } };
  if (typeof result.data?.id !== "string") throw new Error("Apify did not return a run ID");
  return validId(result.data.id);
}

export async function getResearchRun(runId: string): Promise<{ status: string; datasetId: string | null }> {
  const result = await apifyRequest(`/actor-runs/${validId(runId)}`) as { data?: { status?: unknown; defaultDatasetId?: unknown } };
  if (typeof result.data?.status !== "string") throw new Error("Invalid Apify run response");
  const dataset = result.data.defaultDatasetId;
  return { status: result.data.status, datasetId: typeof dataset === "string" ? validId(dataset) : null };
}

/** Only a bounded first page is accepted; source data remains untrusted. */
export async function getResearchItems(datasetId: string): Promise<unknown[]> {
  const data = await apifyRequest(`/datasets/${validId(datasetId)}/items?clean=true&limit=100`);
  if (!Array.isArray(data)) throw new Error("Invalid Apify dataset response");
  return data;
}
