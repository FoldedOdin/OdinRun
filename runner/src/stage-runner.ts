/**
 * stage-runner.ts
 *
 * Executes a single pipeline stage: secret scrubbing, retry loop,
 * remediation rule matching, log streaming, metrics, artifact/cache upload.
 *
 * Publishes typed domain events to the eventBus at each lifecycle point so
 * that the API WebSocket layer (and future external bus) can subscribe without
 * polling.
 */
import type { Logger } from "pino";
import type { PipelineStage } from "./types.js";
import type { RemediationRule } from "./api-client.js";
import {
  upsertStage,
  setStageStatus,
  appendLogs,
  postStageMetrics,
  fetchDiagnosis,
  uploadArtifacts,
  uploadCache,
  downloadCache,
  remediateFailure,
} from "./api-client.js";
import { runContainer, StageTimeoutError } from "./container-runner.js";
import { getDefaultTimeoutMs, getRunnerId } from "./config.js";
import { eventBus } from "./InProcessEventBus.js";
import { createHash, randomUUID } from "node:crypto";

export function buildCacheVolumeBinds(
  pipelineId: string | null,
  branch: string | undefined,
  cache: PipelineStage["cache"],
): string[] {
  if (!cache || process.env.PERSISTENT_CACHE_VOLUMES === "false") return [];

  if (cache.volume) {
    const safeVolume = cache.volume.replace(/[^a-zA-Z0-9_.-]/g, "-");
    const target = cache.mountPath ?? cache.paths[0];
    if (!target) return [];
    const containerTarget = target.startsWith("/") ? target : `/workspace/${target.replace(/^\.\//, "")}`;
    return [`${safeVolume}:${containerTarget}`];
  }

  if (!pipelineId || cache.paths.length === 0) return [];
  const branchKey = branch && branch.trim() !== "" ? branch.trim() : "default";

  return cache.paths.map((p) => {
    const hash = createHash("sha256")
      .update(`${pipelineId}:${branchKey}:${cache.key}:${p}`)
      .digest("hex")
      .slice(0, 20);
    const volName = `odinrun-cache-${hash}`;
    const containerTarget = p.startsWith("/") ? p : `/workspace/${p.replace(/^\.\//, "")}`;
    return `${volName}:${containerTarget}`;
  });
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function publishTimeline(runId: string, stageName: string, status: "Queued" | "Preparing" | "Pulling Image" | "Starting Container" | "Running" | "Succeeded" | "Failed" | "Timed Out" | "Cancelled") {
  eventBus.publish({
    id: randomUUID(),
    version: 1,
    type: "StageTimelineUpdated",
    occurredAt: new Date().toISOString(),
    source: `runner:${getRunnerId()}`,
    payload: {
      type: "StageTimelineUpdated",
      runId,
      stageName,
      status,
    },
  });
}

function buildScrubber(secrets: Record<string, string>): (text: string) => string {
  const secretValues = Object.values(secrets).filter((s) => s.length > 0);
  return (text: string) => {
    let out = text;
    for (const val of secretValues) {
      out = out.split(val).join("***");
    }
    return out;
  };
}

function optionalEnvNumber(name: string): number | null {
  const raw = process.env[name];
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}



// ---------------------------------------------------------------------------
// Core
// ---------------------------------------------------------------------------

export async function runStage(
  logger: Logger,
  runId: string,
  stage: PipelineStage,
  _rules: RemediationRule[],
  _pipelineId: string | null,
  workspacePath: string | null,
  secrets: Record<string, string>,
  branch?: string,
): Promise<void> {
  const stageName = stage.name;
  const image = stage.image;
  const cmd = ["sh", "-lc", stage.run];
  const command = `sh -lc ${JSON.stringify(stage.run)}`;
  const scrub = buildScrubber(secrets);
  const cacheBinds = workspacePath ? buildCacheVolumeBinds(_pipelineId, branch, stage.cache) : [];

  publishTimeline(runId, stageName, "Queued");

  await upsertStage(runId, stageName, { image, command });

  // We will loop forever here; remediation loop handles breaking out when max attempts are reached
  let attempt = 1;
  let maxAttempts = 1; // updated by remediation loop
  let backoffSeconds = 0; // updated by remediation loop

  // Resolve timeout: stage-level → env default → null (no timeout)
  const timeoutMs =
    stage.timeout_minutes != null ? stage.timeout_minutes * 60_000 : getDefaultTimeoutMs();

  while (true) {
    await setStageStatus(runId, stageName, "running");
    eventBus.publish({
      id: randomUUID(),
      version: 1,
      type: "StageStarted",
      occurredAt: new Date().toISOString(),
      source: `runner:${getRunnerId()}`,
      payload: { type: "StageStarted", runId, stageName, image, attempt },
      meta: { pipelineId: _pipelineId },
    });

    if (attempt > 1) {
      eventBus.publish({
        id: randomUUID(),
        version: 1,
        type: "RetryStarted",
        occurredAt: new Date().toISOString(),
        source: `runner:${getRunnerId()}`,
        payload: { type: "RetryStarted", runId, stageName, attempt },
      });
      await appendLogs(
        runId,
        stageName,
        `\n[pipelineos] remediation: retry attempt ${String(attempt)}/${String(maxAttempts)}\n`,
      );
    }

    if (attempt === 1 && workspacePath && stage.cache && cacheBinds.length === 0) {
      publishTimeline(runId, stageName, "Preparing");
      await downloadCache(stage.cache.key, workspacePath, logger);
    }

    const wallStart = Date.now();
    
    publishTimeline(runId, stageName, "Pulling Image"); // runContainer ensures image then starts

    let result: Awaited<ReturnType<typeof runContainer>>;
    try {
      result = await runContainer({
        image,
        cmd,
        env: { ...secrets, ...stage.env },
        onStdout: (chunk) => {
          publishTimeline(runId, stageName, "Running"); // 1st byte means running
          const text = scrub(chunk.toString("utf8"));
          void appendLogs(runId, stageName, text);
          eventBus.publish({
            id: randomUUID(),
            version: 1,
            type: "LogChunkReceived",
            occurredAt: new Date().toISOString(),
            source: `runner:${getRunnerId()}`,
            payload: { type: "LogChunkReceived", runId, stageName, chunk: text, source: "stdout" },
          });
        },
        onStderr: (chunk) => {
          publishTimeline(runId, stageName, "Running"); // 1st byte means running
          const text = scrub(chunk.toString("utf8"));
          void appendLogs(runId, stageName, text);
          eventBus.publish({
            id: randomUUID(),
            version: 1,
            type: "LogChunkReceived",
            occurredAt: new Date().toISOString(),
            source: `runner:${getRunnerId()}`,
            payload: { type: "LogChunkReceived", runId, stageName, chunk: text, source: "stderr" },
          });
        },
        logger,
        workspacePath,
        stageName,
        timeoutMs,
        runId,
        ...(cacheBinds.length > 0 ? { cacheBinds } : {}),
      });
    } catch (err) {
      if (err instanceof StageTimeoutError) {
        publishTimeline(runId, stageName, "Timed Out");
        await setStageStatus(runId, stageName, "failed", 124);
        await appendLogs(runId, stageName, `\n[pipelineos] ${err.message}\n`);
        eventBus.publish({
          id: randomUUID(),
          version: 1,
          type: "StageTimedOut",
          occurredAt: new Date().toISOString(),
          source: `runner:${getRunnerId()}`,
          payload: { type: "StageTimedOut", runId, stageName, limitMs: timeoutMs ?? 0 },
        });
        throw err;
      }
      throw err;
    }

    const wallSeconds = Math.max(0, (Date.now() - wallStart) / 1000);
    const cpuPrice = optionalEnvNumber("COST_CPU_USD_PER_CPU_SECOND") ?? 0.000033;
    const memPrice = optionalEnvNumber("COST_MEM_USD_PER_GB_SECOND") ?? 0.000004;
    const cpuSecs =
      result.cpuSeconds ?? wallSeconds * Math.max(0.2, (result.cpuPercentAvg ?? 50) / 100);
    const memBytes = result.memBytesAvg ?? result.memBytesMax ?? 1024 * 1024 * 1024;
    const memGbSeconds = (memBytes / 1e9) * wallSeconds;
    const costUsdEstimated = cpuSecs * cpuPrice + memGbSeconds * memPrice;

    void postStageMetrics(runId, stageName, {
      cpuSeconds: result.cpuSeconds,
      cpuPercentAvg: result.cpuPercentAvg,
      cpuPercentMax: result.cpuPercentMax,
      memBytesMax: result.memBytesMax,
      costUsdEstimated,
    }).catch(() => undefined);

    if (result.statusCode === 0) {
      publishTimeline(runId, stageName, "Succeeded");
      await setStageStatus(runId, stageName, "success", 0);
      eventBus.publish({
        id: randomUUID(),
        version: 1,
        type: "StageFinished",
        occurredAt: new Date().toISOString(),
        source: `runner:${getRunnerId()}`,
        payload: {
          type: "StageFinished",
          runId,
          stageName,
          exitCode: 0,
          durationMs: Date.now() - wallStart,
        },
      });
      if (attempt > 1) {
        eventBus.publish({
          id: randomUUID(),
          version: 1,
          type: "RetrySucceeded",
          occurredAt: new Date().toISOString(),
          source: `runner:${getRunnerId()}`,
          payload: { type: "RetrySucceeded", runId, stageName, attempt },
        });
      }

      if (workspacePath) {
        if (stage.artifacts && stage.artifacts.length > 0) {
          await uploadArtifacts(runId, stageName, stage.artifacts, workspacePath, logger);
          for (const art of stage.artifacts) {
            eventBus.publish({
              id: randomUUID(),
              version: 1,
              type: "ArtifactUploaded",
              occurredAt: new Date().toISOString(),
              source: `runner:${getRunnerId()}`,
              payload: { type: "ArtifactUploaded", runId, stageName, fileName: art, sizeBytes: 0 },
            });
          }
        }
        if (stage.cache && stage.cache.paths.length > 0 && cacheBinds.length === 0) {
          await uploadCache(stage.cache.key, stage.cache.paths, workspacePath, logger);
        }
      }
      return;
    }

    publishTimeline(runId, stageName, "Failed");
    await setStageStatus(runId, stageName, "failed", result.statusCode);
    eventBus.publish({
      id: randomUUID(),
      version: 1,
      type: "StageFailed",
      occurredAt: new Date().toISOString(),
      source: `runner:${getRunnerId()}`,
      payload: {
        type: "StageFailed",
        runId,
        stageName,
        exitCode: result.statusCode,
        attempt,
        maxAttempts,
      },
    });
    if (attempt > 1) {
      eventBus.publish({
        id: randomUUID(),
        version: 1,
        type: "RetryFailed",
        occurredAt: new Date().toISOString(),
        source: `runner:${getRunnerId()}`,
        payload: { type: "RetryFailed", runId, stageName, attempt },
      });
    }

    const diagnosis = await fetchDiagnosis(runId, stageName);
    if (diagnosis?.summary) {
      await appendLogs(runId, stageName, `[pipelineos] diagnosis: ${diagnosis.summary}\n`);
    }

    // Call remediation endpoint
    const remediation = await remediateFailure(
      runId, 
      stageName, 
      diagnosis?.summary || "Unknown error", // We send the diagnosis summary as a basic error summary, or we could pass stderr.
      result.statusCode
    );

    if (remediation && typeof remediation.action === "string" && remediation.action !== "abort") {
      maxAttempts = remediation.maxAttempts;
      backoffSeconds = remediation.backoffSeconds;
      attempt = remediation.attemptNumber;
      eventBus.publish({
        id: randomUUID(),
        version: 1,
        type: "RetryScheduled",
        occurredAt: new Date().toISOString(),
        source: `runner:${getRunnerId()}`,
        payload: {
          type: "RetryScheduled",
          runId,
          stageName,
          delayMs: Math.max(0, (backoffSeconds ?? 0) * 1000),
        },
      });

      if (remediation.action === "command" && remediation.command && workspacePath) {
        await appendLogs(runId, stageName, `[pipelineos] remediation: running command: ${remediation.command}\n`);
        try {
          const { execSync } = await import("node:child_process");
          const out = execSync(`sh -lc ${JSON.stringify(remediation.command)}`, { cwd: workspacePath });
          await appendLogs(runId, stageName, `[pipelineos] remediation command output:\n${out.toString()}\n`);
        } catch (e: any) {
          await appendLogs(runId, stageName, `[pipelineos] remediation command failed: ${e.message}\n`);
        }
      }

      if (remediation.action === "cleanup" && remediation.cleanupCommand && workspacePath) {
        await appendLogs(runId, stageName, `[pipelineos] remediation: running cleanup command: ${remediation.cleanupCommand}\n`);
        try {
          const { execSync } = await import("node:child_process");
          const out = execSync(`sh -lc ${JSON.stringify(remediation.cleanupCommand)}`, { cwd: workspacePath });
          await appendLogs(runId, stageName, `[pipelineos] remediation cleanup command output:\n${out.toString()}\n`);
        } catch (e: any) {
          await appendLogs(runId, stageName, `[pipelineos] remediation cleanup command failed: ${e.message}\n`);
        }
      }

      if (backoffSeconds > 0) {
        await appendLogs(
          runId,
          stageName,
          `[pipelineos] backoff: waiting ${String(backoffSeconds)}s before retry\n`,
        );
        await sleep(backoffSeconds * 1000);
      }
      continue;
    }

    throw new Error(`stage ${stageName} failed with exit code ${String(result.statusCode)}`);
  }
}
