import fs from "node:fs";
import path from "node:path";

export interface BufferedLogEntry {
  offset: number;
  nextOffset: number;
  byteLength: number;
  event: Record<string, unknown>;
}

interface RunBufferState {
  nextOffset: number;
  totalBytesInMemory: number;
  entries: BufferedLogEntry[];
}

export interface RunLogRingBufferOptions {
  maxEntriesPerRun?: number;
  maxBytesPerRun?: number;
  maxRuns?: number;
  persistDir?: string;
}

function safeRunFileName(runId: string): string {
  return runId.replace(/[^a-zA-Z0-9_.-]/g, "_");
}

export class RunLogRingBuffer {
  private readonly runs = new Map<string, RunBufferState>();
  private readonly maxEntriesPerRun: number;
  private readonly maxBytesPerRun: number;
  private readonly maxRuns: number;
  private readonly persistDir?: string;

  constructor(options: RunLogRingBufferOptions = {}) {
    this.maxEntriesPerRun = options.maxEntriesPerRun ?? 2_000;
    this.maxBytesPerRun = options.maxBytesPerRun ?? 4 * 1024 * 1024;
    this.maxRuns = options.maxRuns ?? 500;
    this.persistDir = options.persistDir;
  }

  public append(
    runId: string,
    event: Record<string, unknown>,
    chunkText?: string,
  ): BufferedLogEntry {
    let state = this.runs.get(runId);
    if (!state) {
      state = { nextOffset: 0, totalBytesInMemory: 0, entries: [] };
      this.runs.set(runId, state);
      this.evictOldRunsIfNeeded();
    }

    const byteLength =
      typeof chunkText === "string" ? Buffer.byteLength(chunkText, "utf8") : 0;
    const offset = state.nextOffset;
    const nextOffset = offset + byteLength;
    state.nextOffset = nextOffset;

    const storedEvent: Record<string, unknown> = {
      ...event,
      offset,
      nextOffset,
    };

    const entry: BufferedLogEntry = {
      offset,
      nextOffset,
      byteLength,
      event: storedEvent,
    };

    state.entries.push(entry);
    state.totalBytesInMemory += byteLength;

    while (
      state.entries.length > this.maxEntriesPerRun ||
      (state.totalBytesInMemory > this.maxBytesPerRun && state.entries.length > 1)
    ) {
      const removed = state.entries.shift();
      if (removed) {
        state.totalBytesInMemory = Math.max(0, state.totalBytesInMemory - removed.byteLength);
      }
    }

    if (this.persistDir) {
      this.appendToDisk(runId, entry);
    }

    return entry;
  }

  public getSince(runId: string, fromOffset: number): BufferedLogEntry[] {
    const safeOffset = Number.isFinite(fromOffset) && fromOffset >= 0 ? Math.floor(fromOffset) : 0;
    let entries = this.runs.get(runId)?.entries;
    if ((!entries || entries.length === 0) && this.persistDir) {
      entries = this.readFromDisk(runId);
    }
    if (!entries || entries.length === 0) return [];

    const out: BufferedLogEntry[] = [];
    for (const entry of entries) {
      if (entry.nextOffset <= safeOffset) {
        continue;
      }

      if (safeOffset > entry.offset && entry.byteLength > 0) {
        const delta = safeOffset - entry.offset;
        const rawChunk =
          typeof entry.event.chunk === "string"
            ? entry.event.chunk
            : typeof (entry.event.payload as Record<string, unknown> | undefined)?.chunk === "string"
              ? ((entry.event.payload as Record<string, unknown>).chunk as string)
              : null;

        if (rawChunk !== null) {
          const sliced = Buffer.from(rawChunk, "utf8").subarray(delta).toString("utf8");
          const slicedEvent: Record<string, unknown> = {
            ...entry.event,
            offset: safeOffset,
            nextOffset: entry.nextOffset,
          };
          if (typeof entry.event.chunk === "string") {
            slicedEvent.chunk = sliced;
          }
          if (
            typeof entry.event.payload === "object" &&
            entry.event.payload !== null &&
            typeof (entry.event.payload as Record<string, unknown>).chunk === "string"
          ) {
            slicedEvent.payload = {
              ...(entry.event.payload as Record<string, unknown>),
              chunk: sliced,
              offset: safeOffset,
              nextOffset: entry.nextOffset,
            };
          }
          out.push({
            offset: safeOffset,
            nextOffset: entry.nextOffset,
            byteLength: entry.nextOffset - safeOffset,
            event: slicedEvent,
          });
          continue;
        }
      }

      out.push(entry);
    }

    return out;
  }

  public getCurrentOffset(runId: string): number {
    return this.runs.get(runId)?.nextOffset ?? 0;
  }

  public clear(runId?: string): void {
    if (runId) {
      this.runs.delete(runId);
    } else {
      this.runs.clear();
    }
  }

  private evictOldRunsIfNeeded(): void {
    while (this.runs.size > this.maxRuns) {
      const oldestKey = this.runs.keys().next().value;
      if (oldestKey !== undefined) {
        this.runs.delete(oldestKey);
      }
    }
  }

  private appendToDisk(runId: string, entry: BufferedLogEntry): void {
    if (!this.persistDir) return;
    try {
      fs.mkdirSync(this.persistDir, { recursive: true });
      const filePath = path.join(this.persistDir, `${safeRunFileName(runId)}.chunks.ndjson`);
      fs.appendFileSync(filePath, `${JSON.stringify(entry)}\n`, "utf8");
    } catch {
      // Non-fatal: in-memory ring buffer remains active
    }
  }

  private readFromDisk(runId: string): BufferedLogEntry[] {
    if (!this.persistDir) return [];
    try {
      const filePath = path.join(this.persistDir, `${safeRunFileName(runId)}.chunks.ndjson`);
      if (!fs.existsSync(filePath)) return [];
      const raw = fs.readFileSync(filePath, "utf8");
      const parsed: BufferedLogEntry[] = [];
      for (const line of raw.split("\n")) {
        if (!line.trim()) continue;
        try {
          const item = JSON.parse(line) as BufferedLogEntry;
          if (typeof item.offset === "number" && typeof item.nextOffset === "number") {
            parsed.push(item);
          }
        } catch {
          // ignore corrupted line
        }
      }
      return parsed;
    } catch {
      return [];
    }
  }
}
