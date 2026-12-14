import { describe, it, expect } from "vitest";
import { parsePrometheusText } from "./system.js";

describe("parsePrometheusText", () => {
  it("parses counters, gauges, and histograms with escaped labels", () => {
    const raw = [
      "# HELP odinrun_runs_queued_total Total pipeline runs queued",
      "# TYPE odinrun_runs_queued_total counter",
      'odinrun_runs_queued_total{pipeline="owner/\\"app\\"",trigger_event="push"} 4',
      "# HELP odinrun_run_duration_seconds Duration of completed pipeline runs in seconds",
      "# TYPE odinrun_run_duration_seconds histogram",
      'odinrun_run_duration_seconds_bucket{pipeline="owner/app",status="success",le="5"} 1',
      'odinrun_run_duration_seconds_bucket{pipeline="owner/app",status="success",le="+Inf"} 1',
      'odinrun_run_duration_seconds_sum{pipeline="owner/app",status="success"} 2.5',
      'odinrun_run_duration_seconds_count{pipeline="owner/app",status="success"} 1',
      "# HELP process_uptime_seconds Process uptime in seconds",
      "# TYPE process_uptime_seconds gauge",
      "process_uptime_seconds 12.345",
    ].join("\n");

    const parsed = parsePrometheusText(raw);
    expect(parsed).toHaveLength(3);

    expect(parsed[0]).toEqual({
      name: "odinrun_runs_queued_total",
      type: "counter",
      help: "Total pipeline runs queued",
      samples: [
        {
          name: "odinrun_runs_queued_total",
          labels: { pipeline: 'owner/"app"', trigger_event: "push" },
          value: 4,
        },
      ],
    });

    expect(parsed[1].name).toBe("odinrun_run_duration_seconds");
    expect(parsed[1].type).toBe("histogram");
    expect(parsed[1].samples).toHaveLength(4);

    expect(parsed[2]).toEqual({
      name: "process_uptime_seconds",
      type: "gauge",
      help: "Process uptime in seconds",
      samples: [{ name: "process_uptime_seconds", labels: {}, value: 12.345 }],
    });
  });
});
