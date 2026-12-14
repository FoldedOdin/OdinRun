import { describe, it, expect, beforeEach } from "vitest";
import { ObservabilityService } from "./observabilityService.js";
import { PrometheusSink } from "./prometheusSink.js";

describe("PrometheusSink", () => {
  let bus: ObservabilityService;
  let sink: PrometheusSink;

  beforeEach(() => {
    bus = new ObservabilityService({ environment: "test", serviceName: "odinrun-api" });
    sink = new PrometheusSink();
    sink.setStatsProvider(() => bus.getStats());
    bus.registerSink(sink);
  });

  it("tracks run lifecycle counters, active gauge, and duration histogram", () => {
    bus.ingestBatch([
      {
        type: "RunQueued",
        payload: { runId: "run-1", pipelineId: "owner/repo", event: "push" },
      },
      {
        type: "RunClaimed",
        source: "runner:r-1",
        payload: { runId: "run-1", runnerId: "r-1", pipelineId: "owner/repo" },
      },
    ]);

    expect(sink.runsQueuedTotal.get({ pipeline: "owner/repo", trigger_event: "push" })).toBe(1);
    expect(sink.runsClaimedTotal.get({ pipeline: "owner/repo", runner_id: "r-1" })).toBe(1);
    expect(sink.runsActive.get({ pipeline: "owner/repo" })).toBe(1);

    bus.ingestBatch([
      {
        type: "RunFinished",
        source: "runner:r-1",
        payload: { runId: "run-1", status: "success", durationMs: 4500 },
      },
      // Subsequent RunStatusChanged for the same run should not double-count completion
      {
        type: "RunStatusChanged",
        source: "api",
        payload: { runId: "run-1", status: "success", durationMs: 4500 },
      },
    ]);

    expect(sink.runsActive.get({ pipeline: "owner/repo" })).toBe(0);
    expect(sink.runsCompletedTotal.get({ pipeline: "owner/repo", status: "success" })).toBe(1);
    expect(sink.runDurationSeconds.getCount({ pipeline: "owner/repo", status: "success" })).toBe(1);
    expect(sink.runDurationSeconds.getSum({ pipeline: "owner/repo", status: "success" })).toBe(4.5);
  });

  it("tracks stage executions, retries, resource metrics, logs, and artifacts", () => {
    bus.ingestBatch([
      {
        type: "RunClaimed",
        source: "runner:r-2",
        payload: { runId: "run-2", runnerId: "r-2", pipelineId: "org/app" },
      },
      {
        type: "StageStarted",
        payload: { runId: "run-2", stageName: "test", attempt: 1 },
      },
      {
        type: "LogChunkReceived",
        payload: { runId: "run-2", stageName: "test", chunk: "hello", source: "stdout" },
      },
      {
        type: "StageMetricsUpdated",
        payload: { runId: "run-2", stageName: "test", cpuPercent: 42.5, memoryBytes: 2048 },
      },
      {
        type: "StageFailed",
        payload: { runId: "run-2", stageName: "test", exitCode: 1, attempt: 1, maxAttempts: 2 },
      },
      {
        type: "RuleMatched",
        payload: { runId: "run-2", stageName: "test", ruleId: "rule-1", actionType: "retry" },
      },
      {
        type: "RetryScheduled",
        payload: { runId: "run-2", stageName: "test", delayMs: 1000 },
      },
      {
        type: "StageStarted",
        payload: { runId: "run-2", stageName: "test", attempt: 2 },
      },
      {
        type: "RetryStarted",
        payload: { runId: "run-2", stageName: "test", attempt: 2 },
      },
      {
        type: "StageFinished",
        payload: { runId: "run-2", stageName: "test", exitCode: 0, durationMs: 2500 },
      },
      {
        type: "RetrySucceeded",
        payload: { runId: "run-2", stageName: "test", attempt: 2 },
      },
      {
        type: "StageMetricsIngested",
        payload: {
          runId: "run-2",
          stageName: "test",
          cpuSeconds: 1.8,
          memBytesMax: 4096,
          costUsdEstimated: 0.0025,
        },
      },
      {
        type: "ArtifactUploaded",
        payload: { runId: "run-2", stageName: "test", fileName: "junit.xml", sizeBytes: 512 },
      },
    ]);

    expect(sink.stagesStartedTotal.get({ pipeline: "org/app", stage: "test" })).toBe(2);
    expect(
      sink.stagesCompletedTotal.get({ pipeline: "org/app", stage: "test", status: "failed" }),
    ).toBe(1);
    expect(
      sink.stagesCompletedTotal.get({ pipeline: "org/app", stage: "test", status: "success" }),
    ).toBe(1);
    expect(
      sink.stageDurationSeconds.getSum({ pipeline: "org/app", stage: "test", status: "success" }),
    ).toBe(2.5);
    expect(sink.stageLiveCpuPercent.get({ pipeline: "org/app", stage: "test" })).toBe(42.5);
    expect(sink.stageLiveMemoryBytes.get({ pipeline: "org/app", stage: "test" })).toBe(2048);
    expect(sink.stageCpuSecondsTotal.get({ pipeline: "org/app", stage: "test" })).toBe(1.8);
    expect(sink.stageMemoryMaxBytes.get({ pipeline: "org/app", stage: "test" })).toBe(4096);
    expect(sink.stageCostUsdTotal.get({ pipeline: "org/app", stage: "test" })).toBeCloseTo(0.0025);
    expect(sink.logChunksTotal.get({ pipeline: "org/app", source: "stdout" })).toBe(1);
    expect(sink.logBytesTotal.get({ pipeline: "org/app", source: "stdout" })).toBe(5);
    expect(sink.artifactsUploadedTotal.get({ pipeline: "org/app", stage: "test" })).toBe(1);
    expect(sink.artifactBytesTotal.get({ pipeline: "org/app", stage: "test" })).toBe(512);
    expect(
      sink.remediationMatchesTotal.get({ pipeline: "org/app", stage: "test", action_type: "retry" }),
    ).toBe(1);
    expect(
      sink.stageRetriesTotal.get({ pipeline: "org/app", stage: "test", outcome: "scheduled" }),
    ).toBe(1);
    expect(
      sink.stageRetriesTotal.get({ pipeline: "org/app", stage: "test", outcome: "started" }),
    ).toBe(1);
    expect(
      sink.stageRetriesTotal.get({ pipeline: "org/app", stage: "test", outcome: "succeeded" }),
    ).toBe(1);
  });

  it("tracks runner fleet heartbeats and offline/draining status", () => {
    bus.ingest({
      type: "RunnerHeartbeat",
      source: "runner:runner-west",
      payload: { runnerId: "runner-west", activeRuns: 2, maxConcurrentRuns: 4 },
    });

    expect(sink.runnerHeartbeatsTotal.get({ runner_id: "runner-west" })).toBe(1);
    expect(sink.runnerActiveRuns.get({ runner_id: "runner-west" })).toBe(2);
    expect(sink.runnerMaxConcurrentRuns.get({ runner_id: "runner-west" })).toBe(4);
    expect(sink.runnerStatus.get({ runner_id: "runner-west" })).toBe(1);

    bus.ingest({
      type: "RunnerDrained",
      payload: { runnerId: "runner-west" },
    });

    expect(sink.runnerStatus.get({ runner_id: "runner-west" })).toBe(0);
  });

  it("renders valid Prometheus text format with escaped labels and resets cleanly", () => {
    bus.ingest({
      type: "RunQueued",
      payload: { runId: "r-esc", pipelineId: 'org/"quoted"\nrepo', event: "push" },
    });

    const output = sink.render();
    expect(output).toContain("# HELP odinrun_runs_queued_total");
    expect(output).toContain("# TYPE odinrun_runs_queued_total counter");
    expect(output).toContain('pipeline="org/\\"quoted\\"\\nrepo"');
    expect(output).toContain("odinrun_event_bus_deduplicated_total 0");
    expect(output).toContain("process_uptime_seconds");

    sink.reset();
    expect(sink.runsQueuedTotal.get({ pipeline: 'org/"quoted"\nrepo', trigger_event: "push" })).toBe(
      0,
    );
  });
});
