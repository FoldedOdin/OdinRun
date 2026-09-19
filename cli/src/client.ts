import fetch from "node-fetch";

export class PipelineClient {
  private baseUrl: string;
  private apiKey: string | undefined;

  constructor(opts: { baseUrl?: string; apiKey?: string } = {}) {
    this.baseUrl = opts.baseUrl || process.env.ODINRUN_URL || process.env.PIPELINEOS_URL || "http://localhost:3001";
    this.apiKey = opts.apiKey || process.env.ODINRUN_API_KEY || process.env.PIPELINEOS_API_KEY;
  }

  private async request(method: string, path: string, body?: any) {
    const url = `${this.baseUrl}${path}`;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (this.apiKey) {
      headers["Authorization"] = `Bearer ${this.apiKey}`;
    }

    const res = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`API Error ${res.status}: ${text}`);
    }

    if (res.status === 204) {
      return null;
    }

    return res.json();
  }

  // --- Rules ---

  async listRules(pipelineId?: string) {
    const query = pipelineId ? `?pipelineId=${encodeURIComponent(pipelineId)}` : "";
    return this.request("GET", `/api/remediation/rules${query}`);
  }

  async addRule(rule: any) {
    return this.request("POST", "/api/remediation/rules", rule);
  }

  async deleteRule(id: string) {
    return this.request("DELETE", `/api/remediation/rules/${id}`);
  }

  // --- Runs ---

  async listRuns(page = 1, limit = 20) {
    return this.request("GET", `/api/runs?page=${page}&limit=${limit}`);
  }

  // --- Runners ---

  async listRunners() {
    return this.request("GET", `/api/runners`);
  }

  async drainRunner(runnerId: string) {
    return this.request("PUT", `/api/runners/${runnerId}/drain`);
  }

  async inspectRun(id: string) {
    return this.request("GET", `/api/runs/${id}`);
  }

  async diagnoseStage(runId: string, stageName: string) {
    return this.request("GET", `/api/runs/${runId}/stages/${stageName}/ai-diagnosis`);
  }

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

  // --- Health ---
  
  async getHealth() {
    return this.request("GET", `/api/health/details`);
  }
}
