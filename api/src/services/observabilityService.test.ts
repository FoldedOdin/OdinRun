import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  ObservabilityService,
  runWithObservabilityContext,
  type EnrichedObservabilityEvent,
  type IObservabilitySink,
} from "./observabilityService.js";

describe("ObservabilityService (enrichment, deduplication, and sinks)", () => {
  let bus: ObservabilityService;

  beforeEach(() => {
    bus = new ObservabilityService({ environment: "test", serviceName: "odinrun-api-test" });
  });

  it("enriches raw events with canonical envelope and metadata fields", () => {
    const received: EnrichedObservabilityEvent[] = [];
    bus.subscribe("StageFailed", (evt) => received.push(evt));

    const result = bus.ingest({
      type: "StageFailed",
      payload: {
        runId: "run-100",
        stageName: "unit-test",
        exitCode: 1,
      },
    });

    expect(result).not.toBeNull();
    expect(received).toHaveLength(1);
    const evt = received[0];
    expect(evt.id).toBeTruthy();
    expect(evt.version).toBe(1);
    expect(evt.type).toBe("StageFailed");
    expect(Number.isNaN(Date.parse(evt.occurredAt))).toBe(false);
    expect(Number.isNaN(Date.parse(evt.ingestedAt))).toBe(false);
    expect(evt.source).toBe("api");
    expect(evt.meta).toMatchObject({
      runId: "run-100",
      stageName: "unit-test",
      correlationId: "run-100",
      severity: "error",
      environment: "test",
      service: "odinrun-api-test",
    });
  });

  it("propagates pipelineId and runnerId across events for the same runId", () => {
    const events: EnrichedObservabilityEvent[] = [];
    bus.subscribeToRun("run-200", (evt) => events.push(evt));

    bus.ingestBatch([
      {
        type: "RunClaimed",
        source: "runner:runner-east-1",
        payload: {
          runId: "run-200",
          runnerId: "runner-east-1",
          pipelineId: "FoldedOdin/OdinRun",
        },
      },
      {
        type: "StageStarted",
        payload: {
          runId: "run-200",
          stageName: "build",
        },
      },
    ]);

    expect(events).toHaveLength(2);
    expect(events[1].meta.pipelineId).toBe("FoldedOdin/OdinRun");
    expect(events[1].meta.runnerId).toBe("runner-east-1");
    expect(events[1].source).toBe("runner:runner-east-1");
  });

  it("attaches AsyncLocalStorage request and trace context automatically", () => {
    let captured: EnrichedObservabilityEvent | null = null;

    runWithObservabilityContext(
      {
        requestId: "req-abc",
        correlationId: "corr-xyz",
        traceId: "4bf92f3577b34da6a3ce929d0e0e4736",
        spanId: "00f067aa0ba902b7",
      },
      () => {
        captured = bus.ingest({
          type: "RunQueued",
          payload: { runId: "run-300", pipelineId: "owner/repo" },
        });
      },
    );

    expect(captured).not.toBeNull();
    expect(captured!.meta.requestId).toBe("req-abc");
    expect(captured!.meta.correlationId).toBe("corr-xyz");
    expect(captured!.meta.traceId).toBe("4bf92f3577b34da6a3ce929d0e0e4736");
    expect(captured!.meta.spanId).toBe("00f067aa0ba902b7");
  });

  it("applies custom enrichers and supports unregistering them", () => {
    const unsub = bus.registerEnricher((evt) => ({
      ...evt,
      meta: { ...evt.meta, region: "us-east-1" },
    }));

    const first = bus.ingest({ type: "RunnerHeartbeat", payload: { runnerId: "r1" } });
    expect(first?.meta.region).toBe("us-east-1");

    unsub();

    const second = bus.ingest({ type: "RunnerHeartbeat", payload: { runnerId: "r1" } });
    expect(second?.meta.region).toBeUndefined();
  });

  it("deduplicates events carrying the same explicit id", () => {
    const received: EnrichedObservabilityEvent[] = [];
    bus.subscribe("*", (evt) => received.push(evt));

    const first = bus.ingest({
      id: "dedup-uuid-1",
      type: "RunFinished",
      payload: { runId: "run-400", status: "success", durationMs: 1200 },
    });
    const duplicate = bus.ingest({
      id: "dedup-uuid-1",
      type: "RunFinished",
      payload: { runId: "run-400", status: "success", durationMs: 1200 },
    });

    expect(first).not.toBeNull();
    expect(duplicate).toBeNull();
    expect(received).toHaveLength(1);
    expect(bus.getStats().ingestedCount).toBe(1);
    expect(bus.getStats().deduplicatedCount).toBe(1);
  });

  it("delivers enriched events to registered sinks and isolates sink errors", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const healthyEvents: EnrichedObservabilityEvent[] = [];

    const failingSyncSink: IObservabilitySink = {
      name: "failing-sync",
      onEvent() {
        throw new Error("sync sink failure");
      },
    };
    const failingAsyncSink: IObservabilitySink = {
      name: "failing-async",
      async onEvent() {
        throw new Error("async sink failure");
      },
    };
    const healthySink: IObservabilitySink = {
      name: "healthy",
      onEvent(evt) {
        healthyEvents.push(evt);
      },
    };

    bus.registerSink(failingSyncSink);
    bus.registerSink(failingAsyncSink);
    const unsubHealthy = bus.registerSink(healthySink);

    bus.ingest({ type: "StageStarted", payload: { runId: "run-500", stageName: "lint" } });

    await new Promise((r) => setTimeout(r, 10));

    expect(healthyEvents).toHaveLength(1);
    expect(bus.getStats().sinkErrorCount).toBe(2);

    unsubHealthy();
    bus.ingest({ type: "StageStarted", payload: { runId: "run-500", stageName: "test" } });
    expect(healthyEvents).toHaveLength(1);

    consoleSpy.mockRestore();
  });
});
