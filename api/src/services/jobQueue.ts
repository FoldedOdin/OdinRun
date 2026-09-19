import { Queue, Worker } from "bullmq";
import type { ConnectionOptions } from "bullmq";
import type { Logger } from "pino";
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

class InMemoryJobQueue implements IJobQueue {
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

function getQueueInstance(logger?: Logger): IJobQueue {
  if (!queueInstance) {
    const redisUrl = process.env.REDIS_URL;
    if (redisUrl && redisUrl.trim() !== "") {
      queueInstance = new RedisJobQueue(redisUrl);
      logger?.info("Using RedisJobQueue for github webhooks");
    } else {
      queueInstance = new InMemoryJobQueue();
      logger?.warn("REDIS_URL not provided. Using InMemoryJobQueue. Jobs will be lost on restart.");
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
