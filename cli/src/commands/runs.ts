import type { Command } from "commander";
import { style as chalk } from "../style.js";
import type { RunStreamEvent } from "../client.js";
import { createClientFromCommand, handleCliError, isJsonOutput, printJson } from "../context.js";
import { colorStatus, formatBytes, formatDuration, formatTimestamp } from "../formatters.js";

export async function watchRun(cmd: Command, runId: string): Promise<void> {
  const client = createClientFromCommand(cmd);
  const jsonMode = isJsonOutput(cmd);

  const initialRun = await client.inspectRun(runId);
  const terminalStatuses = new Set(["success", "failed", "cancelled"]);
  if (terminalStatuses.has(String(initialRun.status).toLowerCase())) {
    if (jsonMode) {
      printJson(initialRun);
    } else {
      console.log(`Run ${runId} already finished with status ${colorStatus(initialRun.status)}.`);
    }
    if (initialRun.status !== "success") {
      process.exitCode = 1;
    }
    return;
  }

  if (!jsonMode) {
    console.log(chalk.cyan(`Streaming live events for run ${runId} (Ctrl+C to stop)...\n`));
  }

  const controller = new AbortController();
  const onSigint = () => controller.abort();
  process.on("SIGINT", onSigint);

  let finalStatus: string | null = null;
  try {
    await client.streamRunEvents(
      runId,
      (event: RunStreamEvent) => {
        if (jsonMode) {
          console.log(JSON.stringify(event));
        } else {
          renderStreamEvent(event);
        }

        if (event.type === "run_status" || event.type === "RunFinished") {
          const status = typeof event.status === "string" ? event.status : null;
          if (status && terminalStatuses.has(status.toLowerCase())) {
            finalStatus = status.toLowerCase();
            controller.abort();
          }
        }
      },
      controller.signal,
    );
  } catch (err: any) {
    if (err?.name !== "AbortError") {
      throw err;
    }
  } finally {
    process.off("SIGINT", onSigint);
  }

  if (finalStatus && finalStatus !== "success") {
    process.exitCode = 1;
  }
}

function renderStreamEvent(event: RunStreamEvent): void {
  const prefix = event.stageName ? chalk.cyan(`[${event.stageName}] `) : "";
  if (event.type === "log" || event.type === "LogChunkReceived") {
    const chunk = typeof event.chunk === "string" ? event.chunk : "";
    const lines = chunk.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (i === lines.length - 1 && line === "") continue;
      console.log(`${prefix}${line}`);
    }
    return;
  }

  if (event.type === "stage_status" || event.type === "StageTimelineUpdated") {
    console.log(`${prefix}${chalk.bold("stage status:")} ${colorStatus(event.status)}`);
    return;
  }

  if (event.type === "run_status" || event.type === "RunFinished") {
    console.log(`\n${chalk.bold("Run status:")} ${colorStatus(event.status)}`);
    return;
  }

  if (event.type === "hello") {
    return;
  }

  if (event.type === "RemediationStarted" || event.type === "RuleMatched" || event.type === "ActionExecuted") {
    console.log(`${prefix}${chalk.magenta(`[remediation:${event.type}]`)} ${JSON.stringify(event)}`);
  }
}

export function registerRunCommands(program: Command): void {
  const runs = program.command("runs").description("Inspect, list, replay, and tail pipeline runs");

  runs
    .command("ls")
    .alias("list")
    .description("List recent runs")
    .option("-p, --pipeline <id>", "Filter by pipeline ID")
    .option("--page <number>", "Page number", "1")
    .option("--limit <number>", "Number of runs to show", "20")
    .action(async (options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        const res = await client.listRuns(
          Number(options.page),
          Number(options.limit),
          options.pipeline,
        );

        if (isJsonOutput(cmd)) {
          printJson(res);
          return;
        }

        const runsList = res.items || [];
        if (runsList.length === 0) {
          console.log(chalk.yellow("No runs found."));
          return;
        }

        console.log(chalk.bold(`Pipeline Runs (page ${res.page}, total ${res.total}):\n`));
        for (const run of runsList) {
          const id = run.id || run._id;
          const sha = typeof run.commitSha === "string" ? run.commitSha.slice(0, 7) : "-";
          const dur = formatDuration(run.durationMs);
          console.log(
            `${colorStatus(run.status).padEnd(18)} ${chalk.white(id)}  ${chalk.cyan(run.pipelineId)} (${run.branch || "-"} @ ${sha})  ${chalk.gray(dur)}`,
          );
        }
      } catch (err) {
        handleCliError("Failed to list runs", err);
      }
    });

  runs
    .command("inspect <id>")
    .alias("show")
    .description("Inspect a specific run in detail")
    .action(async (id, _options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        const run = await client.inspectRun(id);

        if (isJsonOutput(cmd)) {
          printJson(run);
          return;
        }

        console.log(chalk.bold(`Run ID: ${run.id || run._id}`));
        console.log(`Pipeline:   ${run.pipelineId}`);
        console.log(`Status:     ${colorStatus(run.status)}`);
        console.log(`Branch:     ${run.branch || "-"}`);
        console.log(`Event:      ${run.event || "-"} (by ${run.triggeredBy || "-"})`);
        console.log(`Commit:     ${run.commitSha || "-"}`);
        console.log(`Duration:   ${formatDuration(run.durationMs)}`);
        console.log(`Started:    ${formatTimestamp(run.startedAt)}`);
        console.log(`Finished:   ${formatTimestamp(run.finishedAt)}`);

        if (Array.isArray(run.stages) && run.stages.length > 0) {
          console.log(chalk.bold("\nStages:"));
          for (const stage of run.stages) {
            const dur = formatDuration(stage.durationMs);
            const exit = stage.exitCode !== null && stage.exitCode !== undefined ? `exit ${stage.exitCode}` : "";
            const metrics = stage.metrics || {};
            const cpu =
              typeof metrics.cpuPercentAvg === "number"
                ? `CPU ${metrics.cpuPercentAvg.toFixed(1)}%`
                : "";
            const mem =
              typeof metrics.memBytesMax === "number"
                ? `Mem ${formatBytes(metrics.memBytesMax)}`
                : "";
            const cost =
              typeof metrics.costUsdEstimated === "number"
                ? `\$${metrics.costUsdEstimated.toFixed(4)}`
                : "";
            const details = [dur, exit, cpu, mem, cost].filter(Boolean).join(" | ");
            console.log(
              `  ${colorStatus(stage.status).padEnd(18)} ${chalk.white(stage.name)}  ${chalk.gray(details)}`,
            );
          }
        }

        if (Array.isArray(run.remediationHistory) && run.remediationHistory.length > 0) {
          console.log(chalk.bold("\nRemediation Attempts:"));
          for (const rem of run.remediationHistory) {
            console.log(
              `  - ${rem.stageName || "-"}: ${rem.ruleName || rem.ruleId || "rule"} (${rem.outcome || "pending"})`,
            );
          }
        }
      } catch (err) {
        handleCliError("Failed to inspect run", err);
      }
    });

  runs
    .command("replay <id>")
    .description("Replay an existing pipeline run")
    .option("--triggered-by <name>", "Trigger attribution label")
    .option("-f, --follow", "Stream live logs for the replayed run", false)
    .action(async (id, options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        const replay = await client.replayRun(id, options.triggeredBy);
        const replayId = replay.id || replay._id;

        if (isJsonOutput(cmd) && !options.follow) {
          printJson(replay);
          return;
        }

        console.log(chalk.green(`✓ Queued replay run: ${replayId}`));
        if (options.follow && replayId) {
          await watchRun(cmd, replayId);
        }
      } catch (err) {
        handleCliError("Failed to replay run", err);
      }
    });

  runs
    .command("watch <id>")
    .description("Stream live logs and status updates for a running pipeline")
    .action(async (id, _options, cmd) => {
      try {
        await watchRun(cmd, id);
      } catch (err) {
        handleCliError("Failed to watch run", err);
      }
    });

  runs
    .command("logs <id> [stageName]")
    .description("View stored stage logs or follow live logs with --follow")
    .option("-f, --follow", "Stream live logs via SSE", false)
    .action(async (id, stageName, options, cmd) => {
      try {
        if (options.follow) {
          await watchRun(cmd, id);
          return;
        }

        const client = createClientFromCommand(cmd);
        if (stageName) {
          const res = await client.getStageLogs(id, stageName);
          if (isJsonOutput(cmd)) {
            printJson({ runId: id, stageName, logs: res.logs });
            return;
          }
          console.log(res.logs);
          return;
        }

        const run = await client.inspectRun(id);
        const stages = Array.isArray(run.stages) ? run.stages : [];
        if (stages.length === 0) {
          if (isJsonOutput(cmd)) {
            printJson({ runId: id, stages: [] });
          } else {
            console.log(chalk.yellow("No stages recorded for this run yet. Use --follow to watch live."));
          }
          return;
        }

        const logsByStage: Record<string, string> = {};
        for (const stage of stages) {
          try {
            const res = await client.getStageLogs(id, stage.name);
            logsByStage[stage.name] = res.logs;
          } catch {
            logsByStage[stage.name] = typeof stage.logs === "string" ? stage.logs : "";
          }
        }

        if (isJsonOutput(cmd)) {
          printJson({ runId: id, stages: logsByStage });
          return;
        }

        for (const stage of stages) {
          console.log(chalk.bold.cyan(`\n=== Stage: ${stage.name} (${stage.status}) ===`));
          console.log(logsByStage[stage.name] || chalk.gray("(no logs)"));
        }
      } catch (err) {
        handleCliError("Failed to fetch logs", err);
      }
    });

  runs
    .command("artifacts <id>")
    .description("List artifacts produced by a run")
    .action(async (id, _options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        const artifacts = await client.listRunArtifacts(id);

        if (isJsonOutput(cmd)) {
          printJson(artifacts);
          return;
        }

        if (!Array.isArray(artifacts) || artifacts.length === 0) {
          console.log(chalk.yellow("No artifacts found for this run."));
          return;
        }

        console.log(chalk.bold(`Artifacts for run ${id}:\n`));
        for (const art of artifacts) {
          console.log(
            `  ${chalk.cyan(art.id)}  ${art.name}  stage: ${art.stageName}  size: ${formatBytes(art.sizeBytes)}`,
          );
        }
      } catch (err) {
        handleCliError("Failed to list run artifacts", err);
      }
    });

  // Top-level convenience shortcut: `pos logs <runId> [stageName]`
  program
    .command("logs <id> [stageName]")
    .description("Shortcut for `runs logs`: view or stream run logs")
    .option("-f, --follow", "Stream live logs via SSE", false)
    .action(async (id, stageName, options, cmd) => {
      try {
        if (options.follow) {
          await watchRun(cmd, id);
          return;
        }
        const client = createClientFromCommand(cmd);
        if (stageName) {
          const res = await client.getStageLogs(id, stageName);
          if (isJsonOutput(cmd)) {
            printJson({ runId: id, stageName, logs: res.logs });
          } else {
            console.log(res.logs);
          }
          return;
        }
        const run = await client.inspectRun(id);
        const stages = Array.isArray(run.stages) ? run.stages : [];
        if (isJsonOutput(cmd)) {
          printJson({ runId: id, stages });
          return;
        }
        for (const stage of stages) {
          const res = await client.getStageLogs(id, stage.name).catch(() => ({ logs: stage.logs || "" }));
          console.log(chalk.bold.cyan(`\n=== Stage: ${stage.name} (${stage.status}) ===`));
          console.log(res.logs || chalk.gray("(no logs)"));
        }
      } catch (err) {
        handleCliError("Failed to fetch logs", err);
      }
    });
}
