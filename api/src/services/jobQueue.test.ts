import { describe, it, expect, vi, beforeEach } from "vitest";
import { SqliteJobQueue, type SqliteDatabaseLike } from "./jobQueue.js";

interface StoredRow {
  id: string;
  event: "push" | "pull_request";
  delivery_id: string | null;
  payload_json: string;
  status: "pending" | "running" | "completed" | "failed" | "orphaned";
  attempts: number;
  max_attempts: number;
  last_error: string | null;
  locked_at: string | null;
  created_at: string;
  updated_at: string;
}

function makeInMemorySqliteMock(): { db: SqliteDatabaseLike; rows: Map<string, StoredRow> } {
  const rows = new Map<string, StoredRow>();

  const db: SqliteDatabaseLike = {
    open: true,
    exec: vi.fn(),
    prepare(sql: string) {
      return {
        run(...params: unknown[]) {
          if (sql.includes("INSERT OR IGNORE INTO webhook_jobs")) {
            const [id, event, deliveryId, payloadJson, createdAt, updatedAt] = params as [
              string,
              "push" | "pull_request",
              string | null,
              string,
              string,
              string,
            ];
            if (rows.has(id)) return { changes: 0 };
            rows.set(id, {
              id,
              event,
              delivery_id: deliveryId,
              payload_json: payloadJson,
              status: "pending",
              attempts: 0,
              max_attempts: 3,
              last_error: null,
              locked_at: null,
              created_at: createdAt,
              updated_at: updatedAt,
            });
            return { changes: 1 };
          }

          if (sql.includes("SET status = 'orphaned'")) {
            const [updatedAt] = params as [string];
            let changes = 0;
            for (const row of rows.values()) {
              if (row.status === "running") {
                row.status = "orphaned";
                row.updated_at = updatedAt;
                changes += 1;
              }
            }
            return { changes };
          }

          if (sql.includes("SET status = 'pending'") && sql.includes("status = 'orphaned'")) {
            const [updatedAt] = params as [string];
            let changes = 0;
            for (const row of rows.values()) {
              if (row.status === "orphaned" && row.attempts < row.max_attempts) {
                row.status = "pending";
                row.locked_at = null;
                row.updated_at = updatedAt;
                changes += 1;
              }
            }
            return { changes };
          }

          if (sql.includes("SET status = 'failed'") && sql.includes("status = 'orphaned'")) {
            const [updatedAt] = params as [string];
            let changes = 0;
            for (const row of rows.values()) {
              if (row.status === "orphaned" && row.attempts >= row.max_attempts) {
                row.status = "failed";
                row.last_error = row.last_error ?? "orphaned after crash; max attempts exceeded";
                row.updated_at = updatedAt;
                changes += 1;
              }
            }
            return { changes };
          }

          if (sql.includes("SET status = 'running'")) {
            const [lockedAt, updatedAt, id] = params as [string, string, string];
            const row = rows.get(id);
            if (row?.status !== "pending") return { changes: 0 };
            row.status = "running";
            row.attempts += 1;
            row.locked_at = lockedAt;
            row.updated_at = updatedAt;
            return { changes: 1 };
          }

          if (sql.includes("SET status = 'completed'")) {
            const [updatedAt, id] = params as [string, string];
            const row = rows.get(id);
            if (!row) return { changes: 0 };
            row.status = "completed";
            row.locked_at = null;
            row.updated_at = updatedAt;
            return { changes: 1 };
          }

          if (sql.includes("SET status = ?, last_error = ?")) {
            const [status, lastError, updatedAt, id] = params as [
              "pending" | "failed",
              string,
              string,
              string,
            ];
            const row = rows.get(id);
            if (!row) return { changes: 0 };
            row.status = status;
            row.last_error = lastError;
            row.locked_at = null;
            row.updated_at = updatedAt;
            return { changes: 1 };
          }

          return { changes: 0 };
        },
        get() {
          if (sql.includes("FROM webhook_jobs") && sql.includes("WHERE status = 'pending'")) {
            const pending = Array.from(rows.values())
              .filter((r) => r.status === "pending")
              .sort((a, b) => a.created_at.localeCompare(b.created_at));
            return pending[0] ? { ...pending[0] } : undefined;
          }
          return undefined;
        },
        all() {
          return Array.from(rows.values());
        },
      };
    },
  };

  return { db, rows };
}

const silentLogger = {
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
  debug: vi.fn(),
} as never;

describe("SqliteJobQueue", () => {
  let mock: ReturnType<typeof makeInMemorySqliteMock>;
  let queue: SqliteJobQueue;

  beforeEach(() => {
    mock = makeInMemorySqliteMock();
    queue = new SqliteJobQueue(mock.db, 50_000);
  });

  it("persists enqueued jobs, claims them, and marks them completed", async () => {
    const handled: unknown[] = [];
    const sub = queue.consume(silentLogger, async (job) => {
      handled.push(job);
    });

    await queue.enqueue({
      event: "push",
      deliveryId: "deliv-1",
      body: { repository: { full_name: "owner/repo" } },
    });

    await new Promise((r) => setTimeout(r, 10));
    await sub.stop();

    expect(handled).toHaveLength(1);
    expect(mock.rows.get("wh_deliv-1")?.status).toBe("completed");
  });

  it("recovers orphaned running jobs on startup (re-queue retryable, fail exhausted)", async () => {
    mock.rows.set("wh_crash_1", {
      id: "wh_crash_1",
      event: "push",
      delivery_id: "crash-1",
      payload_json: "{}",
      status: "running",
      attempts: 1,
      max_attempts: 3,
      last_error: null,
      locked_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    mock.rows.set("wh_crash_2", {
      id: "wh_crash_2",
      event: "pull_request",
      delivery_id: "crash-2",
      payload_json: "{}",
      status: "running",
      attempts: 3,
      max_attempts: 3,
      last_error: null,
      locked_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    const summary = queue.recoverOrphanedJobs(silentLogger);
    expect(summary).toEqual({ requeued: 1, failed: 1 });
    expect(mock.rows.get("wh_crash_1")?.status).toBe("pending");
    expect(mock.rows.get("wh_crash_2")?.status).toBe("failed");
  });

  it("retries failed jobs up to max_attempts before marking failed", async () => {
    let calls = 0;
    const sub = queue.consume(silentLogger, async () => {
      calls += 1;
      throw new Error("transient failure");
    });

    await queue.enqueue({
      event: "push",
      deliveryId: "retry-1",
      body: { ok: true },
    });
    await new Promise((r) => setTimeout(r, 10));

    expect(calls).toBe(1);
    expect(mock.rows.get("wh_retry-1")?.status).toBe("pending");

    await queue.processNext();
    expect(mock.rows.get("wh_retry-1")?.status).toBe("pending");

    await queue.processNext();
    expect(mock.rows.get("wh_retry-1")?.status).toBe("failed");
    expect(mock.rows.get("wh_retry-1")?.last_error).toContain("transient failure");

    await sub.stop();
  });
});
