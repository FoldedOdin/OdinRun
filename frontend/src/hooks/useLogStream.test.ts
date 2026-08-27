import { describe, expect, it } from "vitest";
import { parseLogStreamEvent, splitLinesPreservingRemainder } from "./useLogStream";

describe("useLogStream helpers", () => {
  it("parses valid structured log events", () => {
    const event = parseLogStreamEvent(
      JSON.stringify({
        type: "log",
        runId: "run-1",
        stageName: "test",
        chunk: "ok\n",
        timestamp: "2026-05-12T00:00:00.000Z",
      }),
    );

    expect(event).toEqual({
      type: "log",
      runId: "run-1",
      stageName: "test",
      chunk: "ok\n",
      timestamp: "2026-05-12T00:00:00.000Z",
    });
  });

  it("parses StageMetricsUpdated telemetry events", () => {
    const event = parseLogStreamEvent(
      JSON.stringify({
        type: "StageMetricsUpdated",
        runId: "run-1",
        stageName: "build",
        cpuPercent: 42.5,
        memoryBytes: 104857600,
        memoryLimitBytes: 2147483648,
        networkRx: 1024,
        networkTx: 2048,
        blockRead: 512,
        blockWrite: 256,
        occurredAt: "2026-05-12T00:01:00.000Z",
      }),
    );

    expect(event).toEqual({
      type: "StageMetricsUpdated",
      runId: "run-1",
      stageName: "build",
      cpuPercent: 42.5,
      memoryBytes: 104857600,
      memoryLimitBytes: 2147483648,
      networkRx: 1024,
      networkTx: 2048,
      blockRead: 512,
      blockWrite: 256,
      occurredAt: "2026-05-12T00:01:00.000Z",
    });
  });

  it("keeps incomplete trailing log lines as a remainder", () => {
    expect(splitLinesPreservingRemainder("first\nsecond")).toEqual({
      lines: ["first"],
      remainder: "second",
    });
  });
});
