import request from "supertest";
import { pino } from "pino";
import type { Logger } from "pino";
import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  findAll: vi.fn(() => Promise.resolve([])),
  upsertSummaryStats: vi.fn(() => Promise.resolve({})),
  runCreate: vi.fn(() => Promise.resolve({ id: "run-1", status: "queued" })),
  fetchPipelineYaml: vi.fn(() => Promise.resolve(null)),
  fetchLatestCommit: vi.fn(() => Promise.resolve("deadbeef")),
}));

vi.mock("../bootstrap/index.js", () => ({
  container: {
    storage: {
      createDirectory: vi.fn(() => Promise.resolve()),
    },
    persistence: {
      pipelineRepository: {
        findAll: mocks.findAll,
        upsertSummaryStats: mocks.upsertSummaryStats,
        delete: vi.fn(() => Promise.resolve(true)),
      },
      runRepository: {
        create: mocks.runCreate,
      },
      pipelineSecretRepository: {
        getSecrets: vi.fn(() => Promise.resolve([])),
        setSecret: vi.fn(),
        deleteSecret: vi.fn(),
      },
    },
  },
}));

vi.mock("../services/githubService.js", () => ({
  githubService: {
    fetchPipelineYaml: mocks.fetchPipelineYaml,
    fetchLatestCommit: mocks.fetchLatestCommit,
    createWebhook: vi.fn(() => Promise.resolve(true)),
  },
}));

import { createApp } from "../app.js";

function createSilentLogger(): Logger {
  return pino({ level: "silent" });
}

describe("Pipeline route runtime schema validation", () => {
  beforeEach(() => {
    mocks.runCreate.mockClear();
    mocks.upsertSummaryStats.mockClear();
  });

  it("rejects invalid pipeline creation payloads via shared schema", async () => {
    const app = createApp(createSilentLogger());
    const res = await request(app)
      .post("/api/pipelines")
      .send({ pipelineId: "", webhookUrl: "http://example.com/hook" })
      .expect(400);

    expect(res.body.error).toBe("invalid_payload");
    expect(Array.isArray(res.body.issues)).toBe(true);
  });

  it("rejects invalid .odinrun.yml on trigger with line-accurate error before queuing", async () => {
    const app = createApp(createSilentLogger());
    const badYaml = [
      "name: Broken CI",
      "stages:",
      "  - name: build",
      "    image: node:20",
      "    run: npm test",
      "    depends_on:",
      "      - nonexistent",
    ].join("\n");

    const res = await request(app)
      .post("/api/pipelines/owner%2Frepo/trigger")
      .send({
        branch: "main",
        commitSha: "abc1234",
        rawYaml: badYaml,
      })
      .expect(400);

    expect(res.body.error).toBe("invalid_pipeline_yaml");
    expect(res.body.message).toContain("line 7");
    expect(mocks.runCreate).not.toHaveBeenCalled();
  });

  it("accepts valid .odinrun.yml on trigger and queues the run", async () => {
    const app = createApp(createSilentLogger());
    const goodYaml = [
      "name: Good CI",
      "stages:",
      "  - name: test",
      "    image: node:20-alpine",
      "    run: npm test",
    ].join("\n");

    const res = await request(app)
      .post("/api/pipelines/owner%2Frepo/trigger")
      .send({
        branch: "main",
        commitSha: "abc1234",
        rawYaml: goodYaml,
      })
      .expect(201);

    expect(res.body.id).toBe("run-1");
    expect(mocks.runCreate).toHaveBeenCalledOnce();
  });
});
