export interface RunStreamEvent {
  type: string;
  runId?: string;
  stageName?: string;
  status?: string;
  chunk?: string;
  source?: "stdout" | "stderr";
  timestamp?: string;
  [key: string]: unknown;
}

export interface TriggerPipelineOptions {
  branch?: string;
  commitSha?: string;
  rawYaml?: string;
}

export class PipelineClient {
  private baseUrl: string;
  private apiKey: string | undefined;

  constructor(opts: { baseUrl?: string; apiKey?: string } = {}) {
    const rawUrl =
      opts.baseUrl ||
      process.env.ODINRUN_URL ||
      process.env.PIPELINEOS_URL ||
      "http://localhost:3001";
    this.baseUrl = rawUrl.replace(/\/+$/, "");
    this.apiKey =
      opts.apiKey ||
      process.env.ODINRUN_API_KEY ||
      process.env.PIPELINEOS_API_KEY ||
      process.env.INTERNAL_API_KEY;
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  private buildHeaders(extra?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...extra,
    };
    if (this.apiKey) {
      headers["Authorization"] = `Bearer ${this.apiKey}`;
    }
    return headers;
  }

  private async request<T = any>(method: string, path: string, body?: unknown): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const headers = this.buildHeaders();

    const res = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`API Error ${res.status}: ${text}`);
    }

    if (res.status === 204) {
      return null as T;
    }

    return (await res.json()) as T;
  }

  private async requestRaw(
    method: string,
    path: string,
    extraHeaders?: Record<string, string>,
    signal?: AbortSignal,
  ): Promise<Response> {
    const url = `${this.baseUrl}${path}`;
    const headers: Record<string, string> = { ...extraHeaders };
    if (this.apiKey) {
      headers["Authorization"] = `Bearer ${this.apiKey}`;
    }

    const res = await fetch(url, {
      method,
      headers,
      signal,
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`API Error ${res.status}: ${text}`);
    }

    return res;
  }

  // --- Health ---

  async getHealth() {
    return this.request("GET", `/api/health/details`);
  }

  async getBasicHealth() {
    return this.request("GET", `/health`);
  }

  async getMetrics(): Promise<string> {
    const res = await this.requestRaw("GET", `/metrics`, {
      Accept: "text/plain",
    });
    return await res.text();
  }

  // --- Setup ---

  async getSetupStatus() {
    return this.request("GET", `/api/setup/status`);
  }

  async initializeProject(repoUrl: string, defaultBranch = "main") {
    return this.request("POST", `/api/setup/initialize-project`, { repoUrl, defaultBranch });
  }

  async commitSetupYaml(repoUrl: string, yamlContent: string) {
    return this.request("POST", `/api/setup/commit-yaml`, { repoUrl, yamlContent });
  }

  // --- Pipelines / Repositories ---

  async listPipelines() {
    return this.request("GET", `/api/pipelines`);
  }

  async addPipeline(input: {
    pipelineId: string;
    webhookUrl: string;
    autoConfigureWebhook?: boolean;
  }) {
    return this.request("POST", `/api/pipelines`, input);
  }

  async deletePipeline(pipelineId: string) {
    return this.request("DELETE", `/api/pipelines/${encodeURIComponent(pipelineId)}`);
  }

  async triggerPipeline(pipelineId: string, opts: TriggerPipelineOptions = {}) {
    return this.request("POST", `/api/pipelines/${encodeURIComponent(pipelineId)}/trigger`, opts);
  }

  async listPipelineSecrets(pipelineId: string) {
    return this.request("GET", `/api/pipelines/${encodeURIComponent(pipelineId)}/secrets`);
  }

  async setPipelineSecrets(pipelineId: string, secrets: Record<string, string>) {
    return this.request("PUT", `/api/pipelines/${encodeURIComponent(pipelineId)}/secrets`, secrets);
  }

  async deletePipelineSecret(pipelineId: string, key: string) {
    return this.request(
      "DELETE",
      `/api/pipelines/${encodeURIComponent(pipelineId)}/secrets/${encodeURIComponent(key)}`,
    );
  }

  // --- Rules ---

  async listRules(pipelineId?: string) {
    const query = pipelineId ? `?pipelineId=${encodeURIComponent(pipelineId)}` : "";
    return this.request("GET", `/api/remediation/rules${query}`);
  }

  async addRule(rule: unknown) {
    return this.request("POST", "/api/remediation/rules", rule);
  }

  async deleteRule(id: string) {
    return this.request("DELETE", `/api/remediation/rules/${encodeURIComponent(id)}`);
  }

  // --- Runs & Logs & Artifacts ---

  async listRuns(page = 1, limit = 20, pipelineId?: string) {
    const query = new URLSearchParams({
      page: page.toString(),
      limit: limit.toString(),
    });
    if (pipelineId) {
      query.set("pipelineId", pipelineId);
    }
    return this.request("GET", `/api/runs?${query.toString()}`);
  }

  async inspectRun(id: string) {
    return this.request("GET", `/api/runs/${encodeURIComponent(id)}`);
  }

  async replayRun(id: string, triggeredBy?: string) {
    return this.request(
      "POST",
      `/api/runs/${encodeURIComponent(id)}/replay`,
      triggeredBy ? { triggeredBy } : {},
    );
  }

  async getStageLogs(runId: string, stageName: string): Promise<{ logs: string }> {
    return this.request(
      "GET",
      `/api/runs/${encodeURIComponent(runId)}/stages/${encodeURIComponent(stageName)}/logs`,
    );
  }

  async streamRunEvents(
    runId: string,
    onEvent: (event: RunStreamEvent) => void,
    signal?: AbortSignal,
    fromOffset?: number,
  ): Promise<void> {
    const query =
      typeof fromOffset === "number" && Number.isFinite(fromOffset) && fromOffset >= 0
        ? `?fromOffset=${Math.floor(fromOffset)}`
        : "";
    const res = await this.requestRaw(
      "GET",
      `/api/runs/${encodeURIComponent(runId)}/stream${query}`,
      { Accept: "text/event-stream" },
      signal,
    );

    if (!res.body) {
      return;
    }

    let buffer = "";
    const processBuffer = (flush = false) => {
      const normalized = buffer.replace(/\r\n/g, "\n");
      const frames = normalized.split("\n\n");
      buffer = flush ? "" : (frames.pop() ?? "");

      for (const frame of frames) {
        const lines = frame.split("\n");
        const dataLines: string[] = [];
        for (const line of lines) {
          if (line.startsWith(":")) continue;
          if (line.startsWith("data:")) {
            dataLines.push(line.slice(5).trimStart());
          }
        }
        if (dataLines.length === 0) continue;
        const rawPayload = dataLines.join("\n");
        try {
          const parsed = JSON.parse(rawPayload) as RunStreamEvent;
          onEvent(parsed);
        } catch {
          // Ignore malformed SSE payloads
        }
      }
    };

    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array | Buffer | string>) {
      buffer += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf-8");
      processBuffer(false);
    }
    if (buffer.trim().length > 0) {
      buffer += "\n\n";
      processBuffer(true);
    }
  }

  async diagnoseStage(runId: string, stageName: string) {
    return this.request(
      "GET",
      `/api/runs/${encodeURIComponent(runId)}/stages/${encodeURIComponent(stageName)}/ai-diagnosis`,
    );
  }

  async heuristicDiagnoseStage(runId: string, stageName: string) {
    return this.request(
      "GET",
      `/api/runs/${encodeURIComponent(runId)}/stages/${encodeURIComponent(stageName)}/diagnosis`,
    );
  }

  async listRunArtifacts(runId: string) {
    return this.request("GET", `/api/runs/${encodeURIComponent(runId)}/artifacts`);
  }

  async downloadRunArtifact(runId: string, name: string): Promise<Buffer> {
    const res = await this.requestRaw(
      "GET",
      `/api/runs/${encodeURIComponent(runId)}/artifacts/${encodeURIComponent(name)}`,
    );
    const arrayBuffer = await res.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  async downloadArtifactById(artifactId: string): Promise<Buffer> {
    const res = await this.requestRaw(
      "GET",
      `/api/artifacts/${encodeURIComponent(artifactId)}/download`,
    );
    const arrayBuffer = await res.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  // --- Runners ---

  async listRunners() {
    return this.request("GET", `/api/runners`);
  }

  async drainRunner(runnerId: string) {
    return this.request("PUT", `/api/runners/${encodeURIComponent(runnerId)}/drain`);
  }

  // --- Secrets (Global) ---

  async listSecrets() {
    return this.request("GET", `/api/secrets`);
  }

  async upsertSecret(name: string, value: string) {
    return this.request("POST", `/api/secrets`, { name, value });
  }

  async deleteSecret(id: string) {
    return this.request("DELETE", `/api/secrets/${encodeURIComponent(id)}`);
  }

  // --- Settings ---

  async getSettings() {
    return this.request("GET", `/api/settings`);
  }

  async updateSettings(updates: Record<string, unknown>) {
    return this.request("PUT", `/api/settings`, updates);
  }

  // --- AI History ---

  async getAiHistory(pipelineId?: string, page = 1, limit = 20) {
    const query = new URLSearchParams({
      page: page.toString(),
      limit: limit.toString(),
    });
    if (pipelineId) {
      query.set("pipelineId", pipelineId);
    }
    return this.request("GET", `/api/remediation/ai-history?${query.toString()}`);
  }

  // --- Analytics ---

  async listAnalyticsPipelines() {
    return this.request("GET", `/api/analytics/pipelines`);
  }

  async getFlakiness(pipelineId: string) {
    return this.request(
      "GET",
      `/api/analytics/flakiness?pipelineId=${encodeURIComponent(pipelineId)}`,
    );
  }

  async getFlakinessHeatmap(pipelineId: string, days = 7) {
    return this.request(
      "GET",
      `/api/analytics/flakiness-heatmap?pipelineId=${encodeURIComponent(pipelineId)}&days=${days}`,
    );
  }

  async getFailureTrends(days = 14) {
    return this.request("GET", `/api/analytics/failure-trends?days=${days}`);
  }

  async getStageCosts(pipelineId: string, days = 14, limit = 10) {
    return this.request(
      "GET",
      `/api/analytics/stage-costs?pipelineId=${encodeURIComponent(pipelineId)}&days=${days}&limit=${limit}`,
    );
  }
}
