import crypto from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { EventEmitter } from "node:events";
import { RunLogRingBuffer, type BufferedLogEntry } from "./logRingBuffer.js";
import { prometheusSink } from "./prometheusSink.js";

export type EventSeverity = "debug" | "info" | "warn" | "error";

export interface ObservabilityContext {
  correlationId?: string;
  requestId?: string;
  traceId?: string;
  spanId?: string;
  pipelineId?: string;
  runId?: string;
  runnerId?: string;
}

export interface EventEnrichmentMeta {
  runId?: string;
  pipelineId?: string;
  stageName?: string;
  runnerId?: string;
  correlationId: string;
  requestId?: string;
  traceId?: string;
  spanId?: string;
  severity: EventSeverity;
  environment: string;
  service: string;
  [key: string]: unknown;
}

export interface EnrichedObservabilityEvent {
  id: string;
  version: number;
  type: string;
  occurredAt: string;
  ingestedAt: string;
  source: string;
  payload: Record<string, unknown>;
  meta: EventEnrichmentMeta;
  [key: string]: unknown;
}

export type EventEnricher = (
  event: EnrichedObservabilityEvent,
) => EnrichedObservabilityEvent | void;

export interface IObservabilitySink {
  readonly name: string;
  onEvent(event: EnrichedObservabilityEvent): void | Promise<void>;
}

export interface ObservabilityStats {
  ingestedCount: number;
  deduplicatedCount: number;
  sinkCount: number;
  sinkErrorCount: number;
}

interface CachedRunContext {
  pipelineId?: string;
  runnerId?: string;
  branch?: string;
  triggerEvent?: string;
}

const observabilityAls = new AsyncLocalStorage<ObservabilityContext>();

export function runWithObservabilityContext<T>(ctx: ObservabilityContext, fn: () => T): T {
  const parent = observabilityAls.getStore();
  const merged = parent ? { ...parent, ...ctx } : ctx;
  return observabilityAls.run(merged, fn);
}

export function getObservabilityContext(): ObservabilityContext | undefined {
  return observabilityAls.getStore();
}

function asNonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function inferSeverity(type: string, payload: Record<string, unknown>): EventSeverity {
  if (
    type === "StageFailed" ||
    type === "StageTimedOut" ||
    type === "RetryFailed" ||
    type === "RunnerOffline"
  ) {
    return "error";
  }
  if (
    (type === "RunFinished" || type === "RunStatusChanged" || type === "run_status") &&
    payload.status === "failed"
  ) {
    return "error";
  }
  if ((type === "StageStatusChanged" || type === "stage_status") && payload.status === "failed") {
    return "error";
  }
  if (type === "RemediationFinished" && payload.outcome === "failure") {
    return "error";
  }
  if (
    type === "RemediationStarted" ||
    type === "RetryScheduled" ||
    type === "StaleRunRecovered" ||
    type === "RunnerDrained"
  ) {
    return "warn";
  }
  if (
    (type === "RunFinished" || type === "RunStatusChanged" || type === "run_status") &&
    payload.status === "cancelled"
  ) {
    return "warn";
  }
  if (
    type === "LogChunkReceived" ||
    type === "log" ||
    type === "RunnerHeartbeat" ||
    type === "RunHeartbeat" ||
    type === "StageMetricsUpdated" ||
    type === "StageMetricsIngested"
  ) {
    return "debug";
  }
  return "info";
}

function parseRunnerIdFromSource(source: string | undefined): string | undefined {
  if (!source) return undefined;
  if (source.startsWith("runner:")) {
    const id = source.slice("runner:".length).trim();
    return id !== "" ? id : undefined;
  }
  return undefined;
}

export interface ObservabilityServiceOptions {
  maxDeduplicationEntries?: number;
  maxRunContextEntries?: number;
  environment?: string;
  serviceName?: string;
}

export class ObservabilityService {
  private readonly emitter = new EventEmitter();
  private readonly enrichers: EventEnricher[] = [];
  private readonly sinks = new Map<string, IObservabilitySink>();
  private readonly seenEventIds = new Set<string>();
  private readonly runContextCache = new Map<string, CachedRunContext>();
  private readonly logBuffer: RunLogRingBuffer;
  private readonly maxDeduplicationEntries: number;
  private readonly maxRunContextEntries: number;
  private readonly environment: string;
  private readonly serviceName: string;

  private ingestedCount = 0;
  private deduplicatedCount = 0;
  private sinkErrorCount = 0;

  constructor(options: ObservabilityServiceOptions = {}) {
    this.emitter.setMaxListeners(100);
    this.maxDeduplicationEntries = options.maxDeduplicationEntries ?? 10_000;
    this.maxRunContextEntries = options.maxRunContextEntries ?? 5_000;
    this.environment = options.environment ?? process.env.NODE_ENV ?? "development";
    this.serviceName = options.serviceName ?? "odinrun-api";
    const persistDir =
      process.env.LOG_STREAM_BUFFER_DIR?.trim() ||
      (this.environment !== "test" && process.env.DATA_DIR
        ? `${process.env.DATA_DIR}/log-stream`
        : undefined);
    this.logBuffer = new RunLogRingBuffer({ persistDir });
  }

  public registerEnricher(enricher: EventEnricher): () => void {
    this.enrichers.push(enricher);
    return () => {
      const idx = this.enrichers.indexOf(enricher);
      if (idx >= 0) {
        this.enrichers.splice(idx, 1);
      }
    };
  }

  public registerSink(sink: IObservabilitySink): () => void {
    this.sinks.set(sink.name, sink);
    return () => {
      const current = this.sinks.get(sink.name);
      if (current === sink) {
        this.sinks.delete(sink.name);
      }
    };
  }

  public getSink(name: string): IObservabilitySink | undefined {
    return this.sinks.get(name);
  }

  public getStats(): ObservabilityStats {
    return {
      ingestedCount: this.ingestedCount,
      deduplicatedCount: this.deduplicatedCount,
      sinkCount: this.sinks.size,
      sinkErrorCount: this.sinkErrorCount,
    };
  }

  public clear(options: { clearSinks?: boolean; clearEnrichers?: boolean } = {}): void {
    this.seenEventIds.clear();
    this.runContextCache.clear();
    this.logBuffer.clear();
    this.ingestedCount = 0;
    this.deduplicatedCount = 0;
    this.sinkErrorCount = 0;
    if (options.clearSinks) {
      this.sinks.clear();
    }
    if (options.clearEnrichers) {
      this.enrichers.length = 0;
    }
  }

  public getBufferedLogsSince(runId: string, fromOffset: number): BufferedLogEntry[] {
    return this.logBuffer.getSince(runId, fromOffset);
  }

  public getLogOffset(runId: string): number {
    return this.logBuffer.getCurrentOffset(runId);
  }

  public ingest(rawEvent: unknown): EnrichedObservabilityEvent | null {
    if (!isPlainObject(rawEvent)) return null;
    const type = asNonEmptyString(rawEvent.type);
    if (!type) return null;

    const explicitId = asNonEmptyString(rawEvent.id);
    if (explicitId) {
      if (this.seenEventIds.has(explicitId)) {
        this.deduplicatedCount += 1;
        return null;
      }
      this.rememberEventId(explicitId);
    }

    let enriched = this.enrichEvent(rawEvent, type, explicitId);
    this.ingestedCount += 1;

    if (
      enriched.meta.runId &&
      (enriched.type === "LogChunkReceived" || enriched.type === "log")
    ) {
      const chunkText =
        typeof enriched.payload.chunk === "string"
          ? enriched.payload.chunk
          : typeof enriched.chunk === "string"
            ? enriched.chunk
            : "";
      const buffered = this.logBuffer.append(enriched.meta.runId, enriched, chunkText);
      enriched = {
        ...enriched,
        offset: buffered.offset,
        nextOffset: buffered.nextOffset,
        payload: {
          ...enriched.payload,
          offset: buffered.offset,
          nextOffset: buffered.nextOffset,
        },
      };
    }

    this.emitter.emit(enriched.type, enriched);
    this.emitter.emit("*", enriched);
    if (enriched.meta.runId) {
      this.emitter.emit(`run:${enriched.meta.runId}`, enriched);
    }

    for (const sink of this.sinks.values()) {
      try {
        void Promise.resolve(sink.onEvent(enriched)).catch((err: unknown) => {
          this.sinkErrorCount += 1;
          console.error(`[ObservabilityService] async sink "${sink.name}" error:`, err);
        });
      } catch (err) {
        this.sinkErrorCount += 1;
        console.error(`[ObservabilityService] sync sink "${sink.name}" error:`, err);
      }
    }

    return enriched;
  }

  public ingestBatch(events: unknown[]): EnrichedObservabilityEvent[] {
    if (!Array.isArray(events)) return [];
    const results: EnrichedObservabilityEvent[] = [];
    for (const event of events) {
      const enriched = this.ingest(event);
      if (enriched !== null) {
        results.push(enriched);
      }
    }
    return results;
  }

  public subscribe(
    eventType: string,
    listener: (event: EnrichedObservabilityEvent) => void,
  ): () => void {
    this.emitter.on(eventType, listener);
    return () => {
      this.emitter.off(eventType, listener);
    };
  }

  public subscribeToRun(
    runId: string,
    listener: (event: EnrichedObservabilityEvent) => void,
  ): () => void {
    const eventName = `run:${runId}`;
    this.emitter.on(eventName, listener);
    return () => {
      this.emitter.off(eventName, listener);
    };
  }

  private rememberEventId(id: string): void {
    this.seenEventIds.add(id);
    if (this.seenEventIds.size > this.maxDeduplicationEntries) {
      const oldest = this.seenEventIds.values().next().value;
      if (oldest !== undefined) {
        this.seenEventIds.delete(oldest);
      }
    }
  }

  private updateRunContextCache(
    runId: string,
    patch: Partial<CachedRunContext>,
  ): CachedRunContext {
    const existing = this.runContextCache.get(runId) ?? {};
    const merged: CachedRunContext = {
      pipelineId: patch.pipelineId ?? existing.pipelineId,
      runnerId: patch.runnerId ?? existing.runnerId,
      branch: patch.branch ?? existing.branch,
      triggerEvent: patch.triggerEvent ?? existing.triggerEvent,
    };
    this.runContextCache.delete(runId);
    this.runContextCache.set(runId, merged);
    if (this.runContextCache.size > this.maxRunContextEntries) {
      const oldestKey = this.runContextCache.keys().next().value;
      if (oldestKey !== undefined) {
        this.runContextCache.delete(oldestKey);
      }
    }
    return merged;
  }

  private enrichEvent(
    raw: Record<string, unknown>,
    type: string,
    explicitId: string | undefined,
  ): EnrichedObservabilityEvent {
    const nowIso = new Date().toISOString();
    const alsCtx = getObservabilityContext();
    const rawMeta = isPlainObject(raw.meta) ? raw.meta : {};
    const payload = isPlainObject(raw.payload) ? { ...raw.payload } : {};

    const id = explicitId ?? crypto.randomUUID();
    const version =
      typeof raw.version === "number" && Number.isFinite(raw.version) ? raw.version : 1;

    const occurredAt =
      asNonEmptyString(raw.occurredAt) ??
      asNonEmptyString(payload.timestamp) ??
      asNonEmptyString(raw.timestamp) ??
      nowIso;

    const rawSource = asNonEmptyString(raw.source);
    const runId =
      asNonEmptyString(payload.runId) ??
      asNonEmptyString(raw.runId) ??
      asNonEmptyString(rawMeta.runId) ??
      alsCtx?.runId;

    const directRunnerId =
      asNonEmptyString(payload.runnerId) ??
      asNonEmptyString(raw.runnerId) ??
      asNonEmptyString(rawMeta.runnerId) ??
      parseRunnerIdFromSource(rawSource) ??
      alsCtx?.runnerId;

    const directPipelineId =
      asNonEmptyString(payload.pipelineId) ??
      asNonEmptyString(raw.pipelineId) ??
      asNonEmptyString(rawMeta.pipelineId) ??
      alsCtx?.pipelineId;

    const directBranch = asNonEmptyString(payload.branch) ?? asNonEmptyString(rawMeta.branch);
    const directTriggerEvent =
      asNonEmptyString(payload.event) ?? asNonEmptyString(rawMeta.triggerEvent);

    let cachedRunCtx: CachedRunContext | undefined;
    if (runId) {
      cachedRunCtx = this.updateRunContextCache(runId, {
        pipelineId: directPipelineId,
        runnerId: directRunnerId,
        branch: directBranch,
        triggerEvent: directTriggerEvent,
      });
    }

    const pipelineId = directPipelineId ?? cachedRunCtx?.pipelineId;
    const runnerId = directRunnerId ?? cachedRunCtx?.runnerId;
    const stageName =
      asNonEmptyString(payload.stageName) ??
      asNonEmptyString(raw.stageName) ??
      asNonEmptyString(rawMeta.stageName);

    const source = rawSource ?? (runnerId ? `runner:${runnerId}` : "api");

    const correlationId =
      asNonEmptyString(raw.correlationId) ??
      asNonEmptyString(rawMeta.correlationId) ??
      alsCtx?.correlationId ??
      runId ??
      id;

    const requestId =
      asNonEmptyString(raw.requestId) ??
      asNonEmptyString(rawMeta.requestId) ??
      alsCtx?.requestId;

    const traceId =
      asNonEmptyString(raw.traceId) ?? asNonEmptyString(rawMeta.traceId) ?? alsCtx?.traceId;
    const spanId =
      asNonEmptyString(raw.spanId) ?? asNonEmptyString(rawMeta.spanId) ?? alsCtx?.spanId;

    const severity = inferSeverity(type, { ...raw, ...payload });

    const meta: EventEnrichmentMeta = {
      ...rawMeta,
      ...(runId ? { runId } : {}),
      ...(pipelineId ? { pipelineId } : {}),
      ...(stageName ? { stageName } : {}),
      ...(runnerId ? { runnerId } : {}),
      ...(cachedRunCtx?.branch ? { branch: cachedRunCtx.branch } : {}),
      ...(cachedRunCtx?.triggerEvent ? { triggerEvent: cachedRunCtx.triggerEvent } : {}),
      correlationId,
      ...(requestId ? { requestId } : {}),
      ...(traceId ? { traceId } : {}),
      ...(spanId ? { spanId } : {}),
      severity,
      environment: asNonEmptyString(rawMeta.environment) ?? this.environment,
      service: asNonEmptyString(rawMeta.service) ?? this.serviceName,
    };

    let enriched: EnrichedObservabilityEvent = {
      ...raw,
      id,
      version,
      type,
      occurredAt,
      ingestedAt: nowIso,
      source,
      payload,
      meta,
    };

    for (const enricher of this.enrichers) {
      try {
        const result = enricher(enriched);
        if (result) {
          enriched = result;
        }
      } catch (err) {
        console.error("[ObservabilityService] custom enricher error:", err);
      }
    }

    return enriched;
  }
}

export const observabilityService = new ObservabilityService();
prometheusSink.setStatsProvider(() => observabilityService.getStats());
observabilityService.registerSink(prometheusSink);
