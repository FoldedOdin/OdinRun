import crypto from "node:crypto";
import { Queue, Worker } from "bullmq";
import type { ConnectionOptions } from "bullmq";
import type { Logger } from "pino";
import { container } from "../bootstrap/index.js";
import { processGithubWebhookEvent } from "./webhookService.js";

type GithubEventName = "push" | "pull_request";

export interface GithubWebhookJob {
  event: GithubEventName;
  deliveryId?: string;
  body: unknown;
}

export interface IJobQueue {
  enqueue(job: GithubWebhookJob): Promise<void>;
  consume(
    logger: Logger,
    handler: (job: GithubWebhookJob) => Promise<void>,
  ): { stop: () => Promise<void> };
  close(): Promise<void>;
}

export interface SqliteStatementLike {
  run(...params: unknown[]): { changes: number };
  get(...params: unknown[]): unknown;
  all(...params: unknown[]): unknown[];
}

export interface SqliteDatabaseLike {
  open?: boolean;
  exec(sql: string): unknown;
  prepare(sql: string): SqliteStatementLike;
}

export const githubWebhookQueueName = "github-webhooks";

function connectionFromRedisUrl(redisUrl: string): ConnectionOptions {
  const url = new URL(redisUrl);
  const port = url.port ? Number(url.port) : 6379;
  if (!Number.isFinite(port) || port <= 0) {
    throw new Error("REDIS_URL port is invalid");
  }

  const base: ConnectionOptions = {
    host: url.hostname,
    port,
  };

  if (url.password) {
    base.password = url.password;
  }

  if (url.protocol === "rediss:") {
    base.tls = {};
  }

  return base;
}

class RedisJobQueue implements IJobQueue {
  private queue: Queue<GithubWebhookJob>;
  private worker?: Worker<GithubWebhookJob>;
  private connection: ConnectionOptions;

  constructor(redisUrl: string) {
    this.connection = connectionFromRedisUrl(redisUrl);
    this.queue = new Queue<GithubWebhookJob>(githubWebhookQueueName, {
      connection: this.connection,
      defaultJobOptions: {
        removeOnComplete: { age: 60 * 60, count: 1000 },
        removeOnFail: { age: 24 * 60 * 60, count: 5000 },
      },
    });
  }

  async enqueue(job: GithubWebhookJob): Promise<void> {
    const jobId = job.deliveryId && job.deliveryId !== "" ? job.deliveryId : undefined;
    await this.queue.add("github", job, { jobId });
  }

  consume(
    logger: Logger,
    handler: (job: GithubWebhookJob) => Promise<void>,
  ): { stop: () => Promise<void> } {
    if (this.worker) {
      const w = this.worker;
      return { stop: async () => await w.close() };
    }

    this.worker = new Worker<GithubWebhookJob>(
      githubWebhookQueueName,
      async (jobData) => {
        await handler(jobData.data);
      },
      { connection: this.connection },
    );

    this.worker.on("error", (err) => {
      logger.error({ err }, "github webhook worker error");
    });

    this.worker.on("failed", (job, err) => {
      logger.warn({ err, jobId: job?.id }, "github webhook job failed");
    });

    logger.info({ queue: this.queue.name }, "github webhook worker started (Redis)");

    return {
      stop: async () => {
        await this.worker?.close();
      },
    };
  }

  async close(): Promise<void> {
    await this.worker?.close();
    await this.queue.close();
  }
}

interface SqliteJobRow {
  id: string;
  event: GithubEventName;
  delivery_id: string | null;
  payload_json: string;
  status: "pending" | "running" | "completed" | "failed" | "orphaned";
  attempts: number;
  max_attempts: number;
}

export class SqliteJobQueue implements IJobQueue {
  private pollTimer?: NodeJS.Timeout;
  private isProcessing = false;
  private isStopped = false;
  private handler?: (job: GithubWebhookJob) => Promise<void>;
  private logger?: Logger;

  constructor(
    private readonly db: SqliteDatabaseLike,
    private readonly pollIntervalMs = 250,
  ) {
    this.ensureTable();
  }

  private ensureTable(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS webhook_jobs (
        id TEXT PRIMARY KEY,
        event TEXT NOT NULL,
        delivery_id TEXT,
        payload_json TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('pending', 'running', 'completed', 'failed', 'orphaned')) DEFAULT 'pending',
        attempts INTEGER NOT NULL DEFAULT 0,
        max_attempts INTEGER NOT NULL DEFAULT 3,
        last_error TEXT,
        locked_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_webhook_jobs_status_created
        ON webhook_jobs (status, created_at);
    `);
  }

  /**
   * Transitions any jobs left in `running` from a prior crash to `orphaned`,
   * then re-queues retryable ones as `pending` or marks exhausted ones `failed`.
   */
  public recoverOrphanedJobs(logger?: Logger): { requeued: number; failed: number } {
    const now = new Date().toISOString();
    const orphanedRes = this.db
      .prepare(`UPDATE webhook_jobs SET status = 'orphaned', updated_at = ? WHERE status = 'running'`)
      .run(now);

    if (orphanedRes.changes === 0) {
      return { requeued: 0, failed: 0 };
    }

    const requeuedRes = this.db
      .prepare(
        `UPDATE webhook_jobs
         SET status = 'pending', locked_at = NULL, updated_at = ?
         WHERE status = 'orphaned' AND attempts < max_attempts`,
      )
      .run(now);

    const failedRes = this.db
      .prepare(
        `UPDATE webhook_jobs
         SET status = 'failed', last_error = COALESCE(last_error, 'orphaned after crash; max attempts exceeded'), updated_at = ?
         WHERE status = 'orphaned' AND attempts >= max_attempts`,
      )
      .run(now);

    logger?.warn(
      { requeued: requeuedRes.changes, failed: failedRes.changes },
      "recovered orphaned SQLite webhook jobs on startup",
    );

    return { requeued: requeuedRes.changes, failed: failedRes.changes };
  }

  async enqueue(job: GithubWebhookJob): Promise<void> {
    const now = new Date().toISOString();
    const id =
      job.deliveryId && job.deliveryId.trim() !== ""
        ? `wh_${job.deliveryId.trim()}`
        : `wh_${crypto.randomUUID()}`;

    this.db
      .prepare(
        `INSERT OR IGNORE INTO webhook_jobs
         (id, event, delivery_id, payload_json, status, attempts, max_attempts, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'pending', 0, 3, ?, ?)`,
      )
      .run(id, job.event, job.deliveryId ?? null, JSON.stringify(job.body ?? {}), now, now);

    if (!this.isStopped && this.handler) {
      void this.processNext();
    }
  }

  consume(
    logger: Logger,
    handler: (job: GithubWebhookJob) => Promise<void>,
  ): { stop: () => Promise<void> } {
    this.handler = handler;
    this.logger = logger;
    this.isStopped = false;

    this.recoverOrphanedJobs(logger);
    logger.info("github webhook worker started (SQLite)");

    void this.processNext();
    this.pollTimer = setInterval(() => {
      void this.processNext();
    }, this.pollIntervalMs);

    return {
      stop: async () => {
        await this.close();
      },
    };
  }

  public async processNext(): Promise<boolean> {
    if (this.isProcessing || this.isStopped || !this.handler) return false;
    this.isProcessing = true;

    try {
      const claimed = this.claimNextPendingJob();
      if (!claimed) return false;

      try {
        const body: unknown = JSON.parse(claimed.payload_json);
        await this.handler({
          event: claimed.event,
          deliveryId: claimed.delivery_id ?? undefined,
          body,
        });
        const now = new Date().toISOString();
        this.db
          .prepare(
            `UPDATE webhook_jobs SET status = 'completed', locked_at = NULL, updated_at = ? WHERE id = ?`,
          )
          .run(now, claimed.id);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const now = new Date().toISOString();
        const nextStatus = claimed.attempts >= claimed.max_attempts ? "failed" : "pending";
        this.db
          .prepare(
            `UPDATE webhook_jobs SET status = ?, last_error = ?, locked_at = NULL, updated_at = ? WHERE id = ?`,
          )
          .run(nextStatus, message, now, claimed.id);
        this.logger?.warn(
          { err, jobId: claimed.id, deliveryId: claimed.delivery_id, nextStatus },
          "sqlite webhook job failed",
        );
      }

      return true;
    } finally {
      this.isProcessing = false;
    }
  }

  private claimNextPendingJob(): SqliteJobRow | null {
    const candidate = this.db
      .prepare(
        `SELECT id, event, delivery_id, payload_json, status, attempts, max_attempts
         FROM webhook_jobs
         WHERE status = 'pending'
         ORDER BY created_at ASC
         LIMIT 1`,
      )
      .get() as SqliteJobRow | undefined;

    if (!candidate) return null;

    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `UPDATE webhook_jobs
         SET status = 'running', attempts = attempts + 1, locked_at = ?, updated_at = ?
         WHERE id = ? AND status = 'pending'`,
      )
      .run(now, now, candidate.id);

    if (res.changes === 0) return null;
    return {
      ...candidate,
      status: "running",
      attempts: candidate.attempts + 1,
    };
  }

  async close(): Promise<void> {
    this.isStopped = true;
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = undefined;
    }
  }
}

export class InMemoryJobQueue implements IJobQueue {
  private jobs: GithubWebhookJob[] = [];
  private isProcessing = false;
  private handler?: (job: GithubWebhookJob) => Promise<void>;
  private logger?: Logger;
  private isStopped = false;

  async enqueue(job: GithubWebhookJob): Promise<void> {
    this.jobs.push(job);
    this.processNext();
  }

  consume(
    logger: Logger,
    handler: (job: GithubWebhookJob) => Promise<void>,
  ): { stop: () => Promise<void> } {
    this.handler = handler;
    this.logger = logger;
    logger.info("github webhook worker started (InMemory)");
    this.processNext();
    return {
      stop: async () => {
        this.isStopped = true;
      },
    };
  }

  private processNext() {
    if (this.isProcessing || this.isStopped || !this.handler || this.jobs.length === 0) return;

    this.isProcessing = true;
    const job = this.jobs.shift();
    if (!job) {
      this.isProcessing = false;
      return;
    }

    this.handler(job)
      .catch((err) => {
        this.logger?.warn({ err, jobId: job.deliveryId }, "github webhook job failed");
      })
      .finally(() => {
        this.isProcessing = false;
        // Schedule next tick to avoid deep call stack
        setImmediate(() => this.processNext());
      });
  }

  async close(): Promise<void> {
    this.isStopped = true;
  }
}

let queueInstance: IJobQueue | undefined;

function tryGetSqliteDb(): SqliteDatabaseLike | null {
  const persistence = container.persistence as { getRawDatabase?: () => unknown };
  if (typeof persistence.getRawDatabase === "function") {
    const raw = persistence.getRawDatabase() as SqliteDatabaseLike | null;
    if (raw && raw.open !== false) {
      return raw;
    }
  }
  return null;
}

function getQueueInstance(logger?: Logger): IJobQueue {
  if (!queueInstance) {
    const redisUrl = process.env.REDIS_URL;
    if (redisUrl && redisUrl.trim() !== "") {
      queueInstance = new RedisJobQueue(redisUrl);
      logger?.info("Using RedisJobQueue for github webhooks");
    } else {
      const sqliteDb = tryGetSqliteDb();
      if (sqliteDb) {
        queueInstance = new SqliteJobQueue(sqliteDb);
        logger?.info("Using durable SqliteJobQueue for github webhooks");
      } else {
        queueInstance = new InMemoryJobQueue();
        logger?.warn("SQLite/Redis unavailable. Using InMemoryJobQueue. Jobs will be lost on restart.");
      }
    }
  }
  return queueInstance;
}

export async function enqueueGithubWebhookJob(input: GithubWebhookJob): Promise<void> {
  const q = getQueueInstance();
  await q.enqueue(input);
}

export function startGithubWebhookWorker(logger: Logger): { stop: () => Promise<void> } {
  const q = getQueueInstance(logger);
  return q.consume(logger, async (job) => {
    await processGithubWebhookEvent({
      event: job.event,
      deliveryId: job.deliveryId,
      body: job.body,
      logger,
    });
  });
}
