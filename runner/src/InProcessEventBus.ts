/**
 * InProcessEventBus.ts
 *
 * EventEmitter-backed implementation of IEventBus with built-in event enrichment,
 * run-context propagation, custom enricher hooks, and sink fanout.
 */
import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import type {
  IEventBus,
  RunnerDomainEvent,
  RunnerDomainEventPayload,
  RunnerEventEnricher,
  RunnerEventMeta,
  RunnerEventSeverity,
  IRunnerEventSink,
  EventHandler,
} from "./events.js";

function inferRunnerSeverity(event: RunnerDomainEvent): RunnerEventSeverity {
  switch (event.type) {
    case "StageFailed":
    case "StageTimedOut":
    case "RetryFailed":
      return "error";
    case "RunFinished":
      return event.payload.type === "RunFinished" && event.payload.status === "failed"
        ? "error"
        : "info";
    case "RemediationFinished":
      return event.payload.type === "RemediationFinished" && event.payload.outcome === "failure"
        ? "error"
        : "info";
    case "RemediationStarted":
    case "RetryScheduled":
      return "warn";
    case "LogChunkReceived":
    case "RunnerHeartbeat":
    case "StageMetricsUpdated":
      return "debug";
    default:
      return "info";
  }
}

function parseRunnerId(source: string, payload: Record<string, unknown>): string | undefined {
  if (typeof payload.runnerId === "string" && payload.runnerId !== "") {
    return payload.runnerId;
  }
  if (source.startsWith("runner:")) {
    const id = source.slice("runner:".length).trim();
    return id !== "" ? id : undefined;
  }
  return undefined;
}

export class InProcessEventBus implements IEventBus {
  private readonly emitter = new EventEmitter();
  private readonly enrichers: RunnerEventEnricher[] = [];
  private readonly sinks = new Map<string, IRunnerEventSink>();
  private readonly runContextCache = new Map<string, { pipelineId?: string | null; runnerId?: string }>();
  private readonly maxRunContextEntries = 2_000;

  constructor() {
    // Prevent Node's default MaxListenersExceededWarning in test environments
    // where many subscriptions are created quickly.
    this.emitter.setMaxListeners(100);
  }

  registerEnricher(enricher: RunnerEventEnricher): () => void {
    this.enrichers.push(enricher);
    return () => {
      const idx = this.enrichers.indexOf(enricher);
      if (idx >= 0) {
        this.enrichers.splice(idx, 1);
      }
    };
  }

  registerSink(sink: IRunnerEventSink): () => void {
    this.sinks.set(sink.name, sink);
    return () => {
      if (this.sinks.get(sink.name) === sink) {
        this.sinks.delete(sink.name);
      }
    };
  }

  publish(event: RunnerDomainEvent): void {
    const enriched = this.enrich(event);
    this.emitter.emit(enriched.type, enriched);
    this.emitter.emit("*", enriched);

    for (const sink of this.sinks.values()) {
      try {
        void Promise.resolve(sink.onEvent(enriched)).catch((err: unknown) => {
          console.error(`[InProcessEventBus] uncaught error in sink "${sink.name}":`, err);
        });
      } catch (err) {
        console.error(`[InProcessEventBus] uncaught error in sink "${sink.name}":`, err);
      }
    }
  }

  subscribe<T extends RunnerDomainEventPayload["type"]>(
    eventType: T,
    handler: EventHandler<T>,
  ): () => void {
    // Cast required because EventEmitter is untyped.
    const listener = (event: Parameters<EventHandler<T>>[0]) => {
      void Promise.resolve(handler(event)).catch((err: unknown) => {
        // Swallow async handler errors — they must not crash the runner.
        console.error(`[InProcessEventBus] uncaught error in handler for "${eventType}":`, err);
      });
    };

    this.emitter.on(eventType, listener as (...args: unknown[]) => void);
    return () => {
      this.emitter.off(eventType, listener as (...args: unknown[]) => void);
    };
  }

  subscribeAll(handler: (event: RunnerDomainEvent) => any): () => void {
    const listener = (event: RunnerDomainEvent) => {
      void Promise.resolve(handler(event)).catch((err: unknown) => {
        console.error(`[InProcessEventBus] uncaught error in subscribeAll handler:`, err);
      });
    };
    this.emitter.on("*", listener);
    return () => {
      this.emitter.off("*", listener);
    };
  }

  private enrich(event: RunnerDomainEvent): RunnerDomainEvent {
    const payloadObj = event.payload as unknown as Record<string, unknown>;
    const existingMeta = event.meta ?? {};
    const runId =
      typeof payloadObj.runId === "string" && payloadObj.runId !== ""
        ? payloadObj.runId
        : typeof existingMeta.runId === "string"
          ? existingMeta.runId
          : undefined;

    const directPipelineId =
      typeof payloadObj.pipelineId === "string" && payloadObj.pipelineId !== ""
        ? payloadObj.pipelineId
        : existingMeta.pipelineId;

    const directRunnerId = parseRunnerId(event.source, payloadObj) ?? existingMeta.runnerId;

    let cachedCtx: { pipelineId?: string | null; runnerId?: string } | undefined;
    if (runId) {
      const prev = this.runContextCache.get(runId) ?? {};
      cachedCtx = {
        pipelineId: directPipelineId !== undefined ? directPipelineId : prev.pipelineId,
        runnerId: directRunnerId ?? prev.runnerId,
      };
      this.runContextCache.delete(runId);
      this.runContextCache.set(runId, cachedCtx);
      if (this.runContextCache.size > this.maxRunContextEntries) {
        const oldestKey = this.runContextCache.keys().next().value;
        if (oldestKey !== undefined) {
          this.runContextCache.delete(oldestKey);
        }
      }
    }

    const stageName =
      typeof payloadObj.stageName === "string" && payloadObj.stageName !== ""
        ? payloadObj.stageName
        : existingMeta.stageName;

    const id = event.id && event.id.trim() !== "" ? event.id : crypto.randomUUID();
    const occurredAt =
      event.occurredAt && event.occurredAt.trim() !== ""
        ? event.occurredAt
        : new Date().toISOString();

    const pipelineId = directPipelineId !== undefined ? directPipelineId : cachedCtx?.pipelineId;
    const runnerId = directRunnerId ?? cachedCtx?.runnerId;

    const meta: RunnerEventMeta = {
      ...existingMeta,
      ...(runId ? { runId } : {}),
      ...(pipelineId !== undefined ? { pipelineId } : {}),
      ...(stageName ? { stageName } : {}),
      ...(runnerId ? { runnerId } : {}),
      correlationId: existingMeta.correlationId ?? runId ?? id,
      severity: existingMeta.severity ?? inferRunnerSeverity(event),
    };

    let enriched: RunnerDomainEvent = {
      ...event,
      id,
      occurredAt,
      meta,
    };

    for (const enricher of this.enrichers) {
      try {
        const next = enricher(enriched);
        if (next) {
          enriched = next;
        }
      } catch (err) {
        console.error("[InProcessEventBus] custom enricher error:", err);
      }
    }

    return enriched;
  }
}

/** Singleton bus — one per runner process. */
export const eventBus: IEventBus = new InProcessEventBus();
