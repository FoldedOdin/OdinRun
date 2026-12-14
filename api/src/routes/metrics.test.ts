import request from "supertest";
import { pino } from "pino";
import type { Logger } from "pino";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createApp } from "../app.js";
import { observabilityService, type EnrichedObservabilityEvent } from "../services/observabilityService.js";
import { prometheusSink } from "../services/prometheusSink.js";

function createSilentLogger(): Logger {
  return pino({ level: "silent" });
}

describe("GET /metrics and HTTP observability middleware", () => {
  const originalMetricsToken = process.env.METRICS_AUTH_TOKEN;
  const originalInternalKey = process.env.INTERNAL_API_KEY;

  beforeEach(() => {
    delete process.env.METRICS_AUTH_TOKEN;
    process.env.INTERNAL_API_KEY = "internal_test_key";
    prometheusSink.reset();
    observabilityService.clear();
  });

  afterEach(() => {
    if (originalMetricsToken === undefined) {
      delete process.env.METRICS_AUTH_TOKEN;
    } else {
      process.env.METRICS_AUTH_TOKEN = originalMetricsToken;
    }
    if (originalInternalKey === undefined) {
      delete process.env.INTERNAL_API_KEY;
    } else {
      process.env.INTERNAL_API_KEY = originalInternalKey;
    }
  });

  it("returns Prometheus text exposition format with runtime and HTTP metrics", async () => {
    const app = createApp(createSilentLogger());

    await request(app).get("/health").expect(200);
    const res = await request(app).get("/metrics").expect(200);

    expect(res.headers["content-type"]).toContain("text/plain");
    expect(res.headers["content-type"]).toContain("version=0.0.4");
    expect(res.text).toContain("# TYPE odinrun_http_requests_total counter");
    expect(res.text).toContain('odinrun_http_requests_total{method="GET",route="/health",status_code="200"} 1');
    expect(res.text).toContain("# TYPE odinrun_http_request_duration_seconds histogram");
    expect(res.text).toContain("process_uptime_seconds");
    expect(res.text).toContain("nodejs_heap_size_used_bytes");
  });

  it("reflects ingested /internal/events domain metrics in /metrics and enriches request trace context", async () => {
    const app = createApp(createSilentLogger());
    const observed: EnrichedObservabilityEvent[] = [];
    const unsub = observabilityService.subscribe("RunClaimed", (e) => observed.push(e));

    try {
      await request(app)
        .post("/internal/events")
        .set("x-internal-api-key", "internal_test_key")
        .set("x-request-id", "req-trace-1")
        .set("traceparent", "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01")
        .send({
          events: [
            {
              id: "evt-http-1",
              type: "RunClaimed",
              source: "runner:runner-9",
              payload: {
                runId: "run-http-1",
                runnerId: "runner-9",
                pipelineId: "FoldedOdin/OdinRun",
              },
            },
            {
              id: "evt-http-2",
              type: "StageFinished",
              source: "runner:runner-9",
              payload: {
                runId: "run-http-1",
                stageName: "build",
                exitCode: 0,
                durationMs: 1500,
              },
            },
          ],
        })
        .expect(204);

      expect(observed).toHaveLength(1);
      expect(observed[0].meta.requestId).toBe("req-trace-1");
      expect(observed[0].meta.traceId).toBe("4bf92f3577b34da6a3ce929d0e0e4736");
      expect(observed[0].meta.spanId).toBe("00f067aa0ba902b7");

      const metricsRes = await request(app).get("/metrics").expect(200);
      expect(metricsRes.text).toContain(
        'odinrun_runs_claimed_total{pipeline="FoldedOdin/OdinRun",runner_id="runner-9"} 1',
      );
      expect(metricsRes.text).toContain(
        'odinrun_stages_completed_total{pipeline="FoldedOdin/OdinRun",stage="build",status="success"} 1',
      );
      expect(metricsRes.text).toContain(
        'odinrun_stage_duration_seconds_sum{pipeline="FoldedOdin/OdinRun",stage="build",status="success"} 1.5',
      );
    } finally {
      unsub();
    }
  });

  it("enforces bearer auth on /metrics when METRICS_AUTH_TOKEN is configured", async () => {
    process.env.METRICS_AUTH_TOKEN = "secret-scrape-token";
    const app = createApp(createSilentLogger());

    await request(app).get("/metrics").expect(401);
    await request(app)
      .get("/metrics")
      .set("Authorization", "Bearer wrong-token")
      .expect(401);
    await request(app)
      .get("/metrics")
      .set("Authorization", "Bearer secret-scrape-token")
      .expect(200);
  });
});
