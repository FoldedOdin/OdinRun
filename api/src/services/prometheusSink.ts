import type {
  EnrichedObservabilityEvent,
  IObservabilitySink,
  ObservabilityStats,
} from "./observabilityService.js";

type Labels = Record<string, string>;

function escapeLabelValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/"/g, '\\"');
}

function formatLabels(labels: Labels, extra?: Labels): string {
  const merged = extra ? { ...labels, ...extra } : labels;
  const entries = Object.entries(merged).sort(([a], [b]) => a.localeCompare(b));
  if (entries.length === 0) return "";
  const formatted = entries.map(([k, v]) => `${k}="${escapeLabelValue(v)}"`).join(",");
  return `{${formatted}}`;
}

function labelsKey(labels: Labels, labelNames: readonly string[]): string {
  return labelNames.map((name) => `${name}=${labels[name] ?? "unknown"}`).join("\u0000");
}

function normalizeLabels(labels: Labels, labelNames: readonly string[]): Labels {
  const out: Labels = {};
  for (const name of labelNames) {
    const raw = labels[name];
    out[name] = typeof raw === "string" && raw.trim() !== "" ? raw.trim() : "unknown";
  }
  return out;
}

class CounterMetric {
  private readonly series = new Map<string, { labels: Labels; value: number }>();

  constructor(
    public readonly name: string,
    public readonly help: string,
    public readonly labelNames: readonly string[] = [],
  ) {}

  inc(labels: Labels = {}, delta = 1): void {
    if (!Number.isFinite(delta) || delta < 0) return;
    const norm = normalizeLabels(labels, this.labelNames);
    const key = labelsKey(norm, this.labelNames);
    const existing = this.series.get(key);
    if (existing) {
      existing.value += delta;
    } else {
      this.series.set(key, { labels: norm, value: delta });
    }
  }

  get(labels: Labels = {}): number {
    const norm = normalizeLabels(labels, this.labelNames);
    return this.series.get(labelsKey(norm, this.labelNames))?.value ?? 0;
  }

  reset(): void {
    this.series.clear();
  }

  render(lines: string[]): void {
    lines.push(`# HELP ${this.name} ${this.help}`);
    lines.push(`# TYPE ${this.name} counter`);
    for (const entry of this.series.values()) {
      lines.push(`${this.name}${formatLabels(entry.labels)} ${entry.value}`);
    }
  }
}

class GaugeMetric {
  private readonly series = new Map<string, { labels: Labels; value: number }>();

  constructor(
    public readonly name: string,
    public readonly help: string,
    public readonly labelNames: readonly string[] = [],
  ) {}

  set(labels: Labels, value: number): void {
    if (!Number.isFinite(value)) return;
    const norm = normalizeLabels(labels, this.labelNames);
    const key = labelsKey(norm, this.labelNames);
    this.series.set(key, { labels: norm, value });
  }

  inc(labels: Labels = {}, delta = 1): void {
    if (!Number.isFinite(delta)) return;
    const norm = normalizeLabels(labels, this.labelNames);
    const key = labelsKey(norm, this.labelNames);
    const existing = this.series.get(key);
    const next = (existing?.value ?? 0) + delta;
    this.series.set(key, { labels: norm, value: next });
  }

  dec(labels: Labels = {}, delta = 1, clampMinZero = false): void {
    if (!Number.isFinite(delta)) return;
    const norm = normalizeLabels(labels, this.labelNames);
    const key = labelsKey(norm, this.labelNames);
    const existing = this.series.get(key);
    let next = (existing?.value ?? 0) - delta;
    if (clampMinZero && next < 0) next = 0;
    this.series.set(key, { labels: norm, value: next });
  }

  get(labels: Labels = {}): number {
    const norm = normalizeLabels(labels, this.labelNames);
    return this.series.get(labelsKey(norm, this.labelNames))?.value ?? 0;
  }

  reset(): void {
    this.series.clear();
  }

  render(lines: string[]): void {
    lines.push(`# HELP ${this.name} ${this.help}`);
    lines.push(`# TYPE ${this.name} gauge`);
    for (const entry of this.series.values()) {
      lines.push(`${this.name}${formatLabels(entry.labels)} ${entry.value}`);
    }
  }
}

interface HistogramEntry {
  labels: Labels;
  bucketCounts: number[];
  sum: number;
  count: number;
}

class HistogramMetric {
  private readonly series = new Map<string, HistogramEntry>();
  private readonly buckets: readonly number[];

  constructor(
    public readonly name: string,
    public readonly help: string,
    public readonly labelNames: readonly string[] = [],
    buckets: readonly number[] = [0.5, 1, 5, 15, 30, 60, 120, 300, 600],
  ) {
    this.buckets = [...buckets].sort((a, b) => a - b);
  }

  observe(labels: Labels, value: number): void {
    if (!Number.isFinite(value) || value < 0) return;
    const norm = normalizeLabels(labels, this.labelNames);
    const key = labelsKey(norm, this.labelNames);
    let entry = this.series.get(key);
    if (!entry) {
      entry = {
        labels: norm,
        bucketCounts: new Array<number>(this.buckets.length).fill(0),
        sum: 0,
        count: 0,
      };
      this.series.set(key, entry);
    }
    entry.sum += value;
    entry.count += 1;
    for (let i = 0; i < this.buckets.length; i += 1) {
      if (value <= this.buckets[i]) {
        entry.bucketCounts[i] += 1;
      }
    }
  }

  getCount(labels: Labels = {}): number {
    const norm = normalizeLabels(labels, this.labelNames);
    return this.series.get(labelsKey(norm, this.labelNames))?.count ?? 0;
  }

  getSum(labels: Labels = {}): number {
    const norm = normalizeLabels(labels, this.labelNames);
    return this.series.get(labelsKey(norm, this.labelNames))?.sum ?? 0;
  }

  reset(): void {
    this.series.clear();
  }

  render(lines: string[]): void {
    lines.push(`# HELP ${this.name} ${this.help}`);
    lines.push(`# TYPE ${this.name} histogram`);
    for (const entry of this.series.values()) {
      for (let i = 0; i < this.buckets.length; i += 1) {
        lines.push(
          `${this.name}_bucket${formatLabels(entry.labels, { le: String(this.buckets[i]) })} ${entry.bucketCounts[i]}`,
        );
      }
      lines.push(`${this.name}_bucket${formatLabels(entry.labels, { le: "+Inf" })} ${entry.count}`);
      lines.push(`${this.name}_sum${formatLabels(entry.labels)} ${entry.sum}`);
      lines.push(`${this.name}_count${formatLabels(entry.labels)} ${entry.count}`);
    }
  }
}

function asString(value: unknown, fallback = "unknown"): string {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : fallback;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function getSourceKind(source: string): string {
  if (source.startsWith("runner:")) return "runner";
  if (source === "api") return "api";
  return "other";
}

function rememberBounded(set: Set<string>, key: string, maxSize: number): void {
  set.add(key);
  if (set.size > maxSize) {
    const oldest = set.keys().next().value;
    if (oldest !== undefined) {
      set.delete(oldest);
    }
  }
}

export class PrometheusSink implements IObservabilitySink {
  public readonly name = "prometheus";

  private statsProvider?: () => ObservabilityStats;
  private readonly activeRuns = new Map<string, string>();
  private readonly completedRuns = new Set<string>();
  private readonly completedStages = new Set<string>();

  public readonly eventsIngestedTotal = new CounterMetric(
    "odinrun_events_ingested_total",
    "Total domain events ingested by the observability bus",
    ["event_type", "source_kind"],
  );

  public readonly runsQueuedTotal = new CounterMetric(
    "odinrun_runs_queued_total",
    "Total pipeline runs queued",
    ["pipeline", "trigger_event"],
  );

  public readonly runsClaimedTotal = new CounterMetric(
    "odinrun_runs_claimed_total",
    "Total pipeline runs claimed by runners",
    ["pipeline", "runner_id"],
  );

  public readonly runsCompletedTotal = new CounterMetric(
    "odinrun_runs_completed_total",
    "Total pipeline runs completed",
    ["pipeline", "status"],
  );

  public readonly runsActive = new GaugeMetric(
    "odinrun_runs_active",
    "Number of currently active pipeline runs",
    ["pipeline"],
  );

  public readonly runDurationSeconds = new HistogramMetric(
    "odinrun_run_duration_seconds",
    "Duration of completed pipeline runs in seconds",
    ["pipeline", "status"],
    [1, 5, 15, 30, 60, 120, 300, 600, 1800, 3600],
  );

  public readonly staleRunsRecoveredTotal = new CounterMetric(
    "odinrun_stale_runs_recovered_total",
    "Total stale pipeline runs marked as failed by recovery",
    ["pipeline"],
  );

  public readonly stagesStartedTotal = new CounterMetric(
    "odinrun_stages_started_total",
    "Total pipeline stages started",
    ["pipeline", "stage"],
  );

  public readonly stagesCompletedTotal = new CounterMetric(
    "odinrun_stages_completed_total",
    "Total pipeline stages completed",
    ["pipeline", "stage", "status"],
  );

  public readonly stageDurationSeconds = new HistogramMetric(
    "odinrun_stage_duration_seconds",
    "Duration of pipeline stage executions in seconds",
    ["pipeline", "stage", "status"],
    [0.5, 1, 5, 15, 30, 60, 120, 300, 600],
  );

  public readonly stageCpuSecondsTotal = new CounterMetric(
    "odinrun_stage_cpu_seconds_total",
    "Cumulative CPU seconds consumed by pipeline stages",
    ["pipeline", "stage"],
  );

  public readonly stageMemoryMaxBytes = new GaugeMetric(
    "odinrun_stage_memory_max_bytes",
    "Peak memory consumption in bytes reported for a pipeline stage",
    ["pipeline", "stage"],
  );

  public readonly stageLiveCpuPercent = new GaugeMetric(
    "odinrun_stage_live_cpu_percent",
    "Latest live CPU utilization percentage sampled for a pipeline stage",
    ["pipeline", "stage"],
  );

  public readonly stageLiveMemoryBytes = new GaugeMetric(
    "odinrun_stage_live_memory_bytes",
    "Latest live memory usage in bytes sampled for a pipeline stage",
    ["pipeline", "stage"],
  );

  public readonly stageCostUsdTotal = new CounterMetric(
    "odinrun_stage_cost_usd_total",
    "Cumulative estimated compute cost in USD for pipeline stages",
    ["pipeline", "stage"],
  );

  public readonly logChunksTotal = new CounterMetric(
    "odinrun_log_chunks_total",
    "Total log chunks ingested",
    ["pipeline", "source"],
  );

  public readonly logBytesTotal = new CounterMetric(
    "odinrun_log_bytes_total",
    "Total bytes of log chunks ingested",
    ["pipeline", "source"],
  );

  public readonly artifactsUploadedTotal = new CounterMetric(
    "odinrun_artifacts_uploaded_total",
    "Total artifacts uploaded",
    ["pipeline", "stage"],
  );

  public readonly artifactBytesTotal = new CounterMetric(
    "odinrun_artifact_bytes_total",
    "Total artifact bytes uploaded",
    ["pipeline", "stage"],
  );

  public readonly remediationMatchesTotal = new CounterMetric(
    "odinrun_remediation_matches_total",
    "Total remediation rules or AI policies matched",
    ["pipeline", "stage", "action_type"],
  );

  public readonly stageRetriesTotal = new CounterMetric(
    "odinrun_stage_retries_total",
    "Total stage retry lifecycle events",
    ["pipeline", "stage", "outcome"],
  );

  public readonly runnerHeartbeatsTotal = new CounterMetric(
    "odinrun_runner_heartbeats_total",
    "Total runner heartbeats received",
    ["runner_id"],
  );

  public readonly runnerActiveRuns = new GaugeMetric(
    "odinrun_runner_active_runs",
    "Active runs reported by each runner",
    ["runner_id"],
  );

  public readonly runnerMaxConcurrentRuns = new GaugeMetric(
    "odinrun_runner_max_concurrent_runs",
    "Configured maximum concurrent runs for each runner",
    ["runner_id"],
  );

  public readonly runnerStatus = new GaugeMetric(
    "odinrun_runner_status",
    "Runner availability status (1 = online, 0 = offline or draining)",
    ["runner_id"],
  );

  public readonly httpRequestsTotal = new CounterMetric(
    "odinrun_http_requests_total",
    "Total HTTP requests served by the API",
    ["method", "route", "status_code"],
  );

  public readonly httpRequestDurationSeconds = new HistogramMetric(
    "odinrun_http_request_duration_seconds",
    "HTTP request duration in seconds",
    ["method", "route"],
    [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  );

  private readonly allMetrics = [
    this.eventsIngestedTotal,
    this.runsQueuedTotal,
    this.runsClaimedTotal,
    this.runsCompletedTotal,
    this.runsActive,
    this.runDurationSeconds,
    this.staleRunsRecoveredTotal,
    this.stagesStartedTotal,
    this.stagesCompletedTotal,
    this.stageDurationSeconds,
    this.stageCpuSecondsTotal,
    this.stageMemoryMaxBytes,
    this.stageLiveCpuPercent,
    this.stageLiveMemoryBytes,
    this.stageCostUsdTotal,
    this.logChunksTotal,
    this.logBytesTotal,
    this.artifactsUploadedTotal,
    this.artifactBytesTotal,
    this.remediationMatchesTotal,
    this.stageRetriesTotal,
    this.runnerHeartbeatsTotal,
    this.runnerActiveRuns,
    this.runnerMaxConcurrentRuns,
    this.runnerStatus,
    this.httpRequestsTotal,
    this.httpRequestDurationSeconds,
  ];

  public setStatsProvider(provider: () => ObservabilityStats): void {
    this.statsProvider = provider;
  }

  public recordHttpRequest(
    method: string,
    route: string,
    statusCode: number,
    durationSeconds: number,
  ): void {
    const normMethod = method.toUpperCase();
    this.httpRequestsTotal.inc({
      method: normMethod,
      route,
      status_code: String(statusCode),
    });
    this.httpRequestDurationSeconds.observe({ method: normMethod, route }, durationSeconds);
  }

  public reset(): void {
    for (const metric of this.allMetrics) {
      metric.reset();
    }
    this.activeRuns.clear();
    this.completedRuns.clear();
    this.completedStages.clear();
  }

  public onEvent(event: EnrichedObservabilityEvent): void {
    const payload = event.payload;
    const meta = event.meta;
    const pipeline = asString(meta.pipelineId ?? payload.pipelineId);
    const stage = asString(meta.stageName ?? payload.stageName);
    const runnerId = asString(meta.runnerId ?? payload.runnerId);
    const runId = asString(meta.runId ?? payload.runId, "");

    this.eventsIngestedTotal.inc({
      event_type: event.type,
      source_kind: getSourceKind(event.source),
    });

    switch (event.type) {
      case "RunQueued": {
        const triggerEvent = asString(payload.event ?? meta.triggerEvent);
        this.runsQueuedTotal.inc({ pipeline, trigger_event: triggerEvent });
        break;
      }

      case "RunClaimed": {
        this.runsClaimedTotal.inc({ pipeline, runner_id: runnerId });
        this.markRunActive(runId, pipeline);
        break;
      }

      case "RunFinished": {
        const status = asString(payload.status);
        const durationMs = asNumber(payload.durationMs);
        this.markRunInactive(runId, pipeline);
        this.recordRunCompletion(runId, pipeline, status, durationMs);
        break;
      }

      case "RunStatusChanged":
      case "run_status": {
        const status = asString(payload.status ?? event.status);
        const durationMs = asNumber(payload.durationMs);
        if (status === "running") {
          this.markRunActive(runId, pipeline);
        } else if (status === "success" || status === "failed" || status === "cancelled") {
          this.markRunInactive(runId, pipeline);
          this.recordRunCompletion(runId, pipeline, status, durationMs);
        }
        break;
      }

      case "StaleRunRecovered": {
        this.staleRunsRecoveredTotal.inc({ pipeline });
        this.markRunInactive(runId, pipeline);
        this.recordRunCompletion(runId, pipeline, "failed", null);
        break;
      }

      case "StageStarted": {
        if (runId && stage !== "unknown") {
          this.completedStages.delete(`${runId}:${stage}`);
        }
        this.stagesStartedTotal.inc({ pipeline, stage });
        break;
      }

      case "StageFinished": {
        const exitCode = asNumber(payload.exitCode);
        const status = exitCode === 0 ? "success" : "failed";
        const durationMs = asNumber(payload.durationMs);
        this.recordStageCompletion(runId, pipeline, stage, status, durationMs);
        break;
      }

      case "StageFailed": {
        this.recordStageCompletion(runId, pipeline, stage, "failed", null);
        break;
      }

      case "StageTimedOut": {
        const limitMs = asNumber(payload.limitMs);
        this.recordStageCompletion(runId, pipeline, stage, "timed_out", limitMs);
        break;
      }

      case "StageStatusChanged":
      case "stage_status": {
        const status = asString(payload.status ?? event.status);
        const durationMs = asNumber(payload.durationMs);
        if (status === "running") {
          if (runId && stage !== "unknown") {
            this.completedStages.delete(`${runId}:${stage}`);
          }
          // Only count started here if StageStarted wasn't emitted separately?
          // Keep StageStarted as the canonical counter, or track StageStatusChanged(running) only if no StageStarted.
        } else if (status === "success" || status === "failed" || status === "skipped") {
          this.recordStageCompletion(runId, pipeline, stage, status, durationMs);
        }
        break;
      }

      case "StageMetricsIngested": {
        const cpuSeconds = asNumber(payload.cpuSeconds);
        const memBytesMax = asNumber(payload.memBytesMax);
        const costUsd = asNumber(payload.costUsdEstimated);
        if (cpuSeconds !== null && cpuSeconds >= 0) {
          this.stageCpuSecondsTotal.inc({ pipeline, stage }, cpuSeconds);
        }
        if (memBytesMax !== null && memBytesMax >= 0) {
          this.stageMemoryMaxBytes.set({ pipeline, stage }, memBytesMax);
        }
        if (costUsd !== null && costUsd >= 0) {
          this.stageCostUsdTotal.inc({ pipeline, stage }, costUsd);
        }
        break;
      }

      case "StageMetricsUpdated": {
        const cpuPercent = asNumber(payload.cpuPercent);
        const memoryBytes = asNumber(payload.memoryBytes);
        if (cpuPercent !== null && cpuPercent >= 0) {
          this.stageLiveCpuPercent.set({ pipeline, stage }, cpuPercent);
        }
        if (memoryBytes !== null && memoryBytes >= 0) {
          this.stageLiveMemoryBytes.set({ pipeline, stage }, memoryBytes);
        }
        break;
      }

      case "LogChunkReceived":
      case "log": {
        const chunk =
          typeof payload.chunk === "string"
            ? payload.chunk
            : typeof event.chunk === "string"
              ? event.chunk
              : "";
        const logSource = asString(payload.source, "unknown");
        this.logChunksTotal.inc({ pipeline, source: logSource });
        if (chunk.length > 0) {
          this.logBytesTotal.inc(
            { pipeline, source: logSource },
            Buffer.byteLength(chunk, "utf8"),
          );
        }
        break;
      }

      case "ArtifactUploaded": {
        const sizeBytes = asNumber(payload.sizeBytes);
        this.artifactsUploadedTotal.inc({ pipeline, stage });
        if (sizeBytes !== null && sizeBytes >= 0) {
          this.artifactBytesTotal.inc({ pipeline, stage }, sizeBytes);
        }
        break;
      }

      case "RuleMatched": {
        const actionType = asString(payload.actionType);
        this.remediationMatchesTotal.inc({ pipeline, stage, action_type: actionType });
        break;
      }

      case "RetryScheduled": {
        this.stageRetriesTotal.inc({ pipeline, stage, outcome: "scheduled" });
        break;
      }

      case "RetryStarted": {
        this.stageRetriesTotal.inc({ pipeline, stage, outcome: "started" });
        break;
      }

      case "RetrySucceeded": {
        this.stageRetriesTotal.inc({ pipeline, stage, outcome: "succeeded" });
        break;
      }

      case "RetryFailed": {
        this.stageRetriesTotal.inc({ pipeline, stage, outcome: "failed" });
        break;
      }

      case "RunnerHeartbeat": {
        this.runnerHeartbeatsTotal.inc({ runner_id: runnerId });
        const activeRuns = asNumber(payload.activeRuns);
        const maxConcurrentRuns = asNumber(payload.maxConcurrentRuns);
        if (activeRuns !== null) {
          this.runnerActiveRuns.set({ runner_id: runnerId }, activeRuns);
        }
        if (maxConcurrentRuns !== null) {
          this.runnerMaxConcurrentRuns.set({ runner_id: runnerId }, maxConcurrentRuns);
        }
        this.runnerStatus.set({ runner_id: runnerId }, 1);
        break;
      }

      case "RunnerDrained":
      case "RunnerOffline": {
        this.runnerStatus.set({ runner_id: runnerId }, 0);
        break;
      }

      default:
        break;
    }
  }

  public render(): string {
    const lines: string[] = [];

    for (const metric of this.allMetrics) {
      metric.render(lines);
    }

    if (this.statsProvider) {
      const stats = this.statsProvider();
      lines.push(
        "# HELP odinrun_event_bus_deduplicated_total Total duplicate domain events dropped by the bus",
      );
      lines.push("# TYPE odinrun_event_bus_deduplicated_total counter");
      lines.push(`odinrun_event_bus_deduplicated_total ${stats.deduplicatedCount}`);

      lines.push(
        "# HELP odinrun_event_bus_sink_errors_total Total errors thrown by observability sinks",
      );
      lines.push("# TYPE odinrun_event_bus_sink_errors_total counter");
      lines.push(`odinrun_event_bus_sink_errors_total ${stats.sinkErrorCount}`);
    }

    const mem = process.memoryUsage();
    lines.push("# HELP process_uptime_seconds Process uptime in seconds");
    lines.push("# TYPE process_uptime_seconds gauge");
    lines.push(`process_uptime_seconds ${process.uptime().toFixed(3)}`);

    lines.push("# HELP process_resident_memory_bytes Resident memory size in bytes");
    lines.push("# TYPE process_resident_memory_bytes gauge");
    lines.push(`process_resident_memory_bytes ${mem.rss}`);

    lines.push("# HELP nodejs_heap_size_total_bytes Total V8 heap size in bytes");
    lines.push("# TYPE nodejs_heap_size_total_bytes gauge");
    lines.push(`nodejs_heap_size_total_bytes ${mem.heapTotal}`);

    lines.push("# HELP nodejs_heap_size_used_bytes Used V8 heap size in bytes");
    lines.push("# TYPE nodejs_heap_size_used_bytes gauge");
    lines.push(`nodejs_heap_size_used_bytes ${mem.heapUsed}`);

    return `${lines.join("\n")}\n`;
  }

  private markRunActive(runId: string, pipeline: string): void {
    if (!runId) {
      this.runsActive.inc({ pipeline });
      return;
    }
    if (!this.activeRuns.has(runId)) {
      this.activeRuns.set(runId, pipeline);
      this.runsActive.inc({ pipeline });
    }
  }

  private markRunInactive(runId: string, fallbackPipeline: string): void {
    if (!runId) {
      this.runsActive.dec({ pipeline: fallbackPipeline }, 1, true);
      return;
    }
    const trackedPipeline = this.activeRuns.get(runId);
    if (trackedPipeline !== undefined) {
      this.activeRuns.delete(runId);
      this.runsActive.dec({ pipeline: trackedPipeline }, 1, true);
    }
  }

  private recordRunCompletion(
    runId: string,
    pipeline: string,
    status: string,
    durationMs: number | null,
  ): void {
    if (runId) {
      if (this.completedRuns.has(runId)) return;
      rememberBounded(this.completedRuns, runId, 10_000);
    }
    this.runsCompletedTotal.inc({ pipeline, status });
    if (durationMs !== null && durationMs >= 0) {
      this.runDurationSeconds.observe({ pipeline, status }, durationMs / 1000);
    }
  }

  private recordStageCompletion(
    runId: string,
    pipeline: string,
    stage: string,
    status: string,
    durationMs: number | null,
  ): void {
    if (runId && stage !== "unknown") {
      const key = `${runId}:${stage}`;
      if (this.completedStages.has(key)) return;
      rememberBounded(this.completedStages, key, 20_000);
    }
    this.stagesCompletedTotal.inc({ pipeline, stage, status });
    if (durationMs !== null && durationMs >= 0) {
      this.stageDurationSeconds.observe({ pipeline, stage, status }, durationMs / 1000);
    }
  }
}

export const prometheusSink = new PrometheusSink();
