import { Readable } from "node:stream";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { PipelineClient, type RunStreamEvent } from "./client.js";

// Mock the node-fetch module
const fetchMock = vi.fn();
vi.mock("node-fetch", () => {
  return {
    default: (...args: any[]) => fetchMock(...args),
  };
});

describe("PipelineClient", () => {
  let client: PipelineClient;

  beforeEach(() => {
    fetchMock.mockReset();
    client = new PipelineClient({ baseUrl: "http://test/", apiKey: "test-key" });
  });

  it("strips trailing slashes from baseUrl", () => {
    expect(client.getBaseUrl()).toBe("http://test");
  });

  it("should list rules", async () => {
    const mockResponse = { rules: [{ id: "rule1" }] };
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => mockResponse,
    });

    const res = await client.listRules();
    expect(res).toEqual(mockResponse);
    expect(fetchMock).toHaveBeenCalledWith("http://test/api/remediation/rules", {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer test-key",
      },
      body: undefined,
    });
  });

  it("should add a rule", async () => {
    const newRule = { name: "Test Rule", stagePattern: "build", action: { type: "retry" } };
    const mockResponse = { id: "rule123", ...newRule };

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => mockResponse,
    });

    const res = await client.addRule(newRule);
    expect(res).toEqual(mockResponse);
    expect(fetchMock).toHaveBeenCalledWith("http://test/api/remediation/rules", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer test-key",
      },
      body: JSON.stringify(newRule),
    });
  });

  it("should delete a rule", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 204,
    });

    const res = await client.deleteRule("rule1");
    expect(res).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith("http://test/api/remediation/rules/rule1", {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer test-key",
      },
      body: undefined,
    });
  });

  it("should handle API errors", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 400,
      text: async () => JSON.stringify({ error: "invalid_rule" }),
    });

    await expect(client.listRules()).rejects.toThrow('API Error 400: {"error":"invalid_rule"}');
  });

  it("encodes pipelineId with slash when triggering or deleting pipelines", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({ id: "run-1", status: "queued" }),
    });

    const triggered = await client.triggerPipeline("owner/repo", {
      branch: "main",
      commitSha: "abc1234",
    });
    expect(triggered).toEqual({ id: "run-1", status: "queued" });
    expect(fetchMock).toHaveBeenCalledWith(
      "http://test/api/pipelines/owner%2Frepo/trigger",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer test-key",
        },
        body: JSON.stringify({ branch: "main", commitSha: "abc1234" }),
      },
    );

    fetchMock.mockResolvedValueOnce({ ok: true, status: 204 });
    await client.deletePipeline("owner/repo");
    expect(fetchMock).toHaveBeenLastCalledWith("http://test/api/pipelines/owner%2Frepo", {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer test-key",
      },
      body: undefined,
    });
  });

  it("supports runs replay, logs, and analytics endpoints", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 202,
      json: async () => ({ id: "run-2", status: "queued" }),
    });
    const replay = await client.replayRun("run-1", "cli-user");
    expect(replay).toEqual({ id: "run-2", status: "queued" });
    expect(fetchMock).toHaveBeenCalledWith("http://test/api/runs/run-1/replay", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer test-key",
      },
      body: JSON.stringify({ triggeredBy: "cli-user" }),
    });

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ pipelineId: "owner/repo", scores: [] }),
    });
    await client.getFlakiness("owner/repo");
    expect(fetchMock).toHaveBeenLastCalledWith(
      "http://test/api/analytics/flakiness?pipelineId=owner%2Frepo",
      {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer test-key",
        },
        body: undefined,
      },
    );
  });

  it("supports global secrets and settings updates", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({ id: "sec-1", name: "NPM_TOKEN" }),
    });
    const sec = await client.upsertSecret("NPM_TOKEN", "secret-val");
    expect(sec).toEqual({ id: "sec-1", name: "NPM_TOKEN" });

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ github_pat: "************************" }),
    });
    const settings = await client.updateSettings({ github_pat: "ghp_123" });
    expect(settings).toEqual({ github_pat: "************************" });
  });

  it("parses chunked SSE frames in streamRunEvents", async () => {
    const stream = Readable.from([
      'data: {"type":"hello","runId":"run-1"}\n\n: ping\n\ndata: {"type":"log",',
      '"stageName":"test","chunk":"line 1\\nline 2"}\n\n',
      'data: {"type":"run_status","runId":"run-1","status":"success"}\n\n',
    ]);

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      body: stream,
    });

    const events: RunStreamEvent[] = [];
    await client.streamRunEvents("run-1", (ev) => events.push(ev));

    expect(events).toEqual([
      { type: "hello", runId: "run-1" },
      { type: "log", stageName: "test", chunk: "line 1\nline 2" },
      { type: "run_status", runId: "run-1", status: "success" },
    ]);
  });

  it("downloads artifact buffers via downloadRunArtifact", async () => {
    const bytes = new Uint8Array([1, 2, 3, 4]).buffer;
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      arrayBuffer: async () => bytes,
    });

    const buf = await client.downloadRunArtifact("run-1", "dist");
    expect(buf).toEqual(Buffer.from([1, 2, 3, 4]));
    expect(fetchMock).toHaveBeenCalledWith("http://test/api/runs/run-1/artifacts/dist", {
      method: "GET",
      headers: {
        Authorization: "Bearer test-key",
      },
      signal: undefined,
    });
  });

  it("fetches raw Prometheus metrics via getMetrics", async () => {
    const promText = "# TYPE odinrun_runs_queued_total counter\nodinrun_runs_queued_total 3\n";
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => promText,
    });

    const text = await client.getMetrics();
    expect(text).toBe(promText);
    expect(fetchMock).toHaveBeenCalledWith("http://test/metrics", {
      method: "GET",
      headers: {
        Accept: "text/plain",
        Authorization: "Bearer test-key",
      },
      signal: undefined,
    });
  });
});
