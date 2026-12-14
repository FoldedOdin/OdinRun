import type { Command } from "commander";
import { style as chalk } from "../style.js";
import { createClientFromCommand, handleCliError, isJsonOutput, printJson } from "../context.js";
import { formatTimestamp } from "../formatters.js";

export function registerAiCommands(program: Command): void {
  program
    .command("diagnose <runId> <stageName>")
    .description("Fetch an AI (or heuristic) diagnosis and recovery plan for a failed stage")
    .option("--heuristic", "Use fast local heuristic pattern analysis instead of LLM", false)
    .action(async (runId, stageName, options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);

        if (options.heuristic) {
          const result = await client.heuristicDiagnoseStage(runId, stageName);
          if (isJsonOutput(cmd)) {
            printJson(result);
            return;
          }
          console.log(chalk.bold("\nHeuristic Diagnosis:\n"));
          console.log(`${chalk.cyan("Summary:")} ${result.summary}`);
          if (Array.isArray(result.patterns) && result.patterns.length > 0) {
            console.log(`${chalk.cyan("Patterns:")} ${result.patterns.join(", ")}`);
          }
          if (Array.isArray(result.hints) && result.hints.length > 0) {
            console.log(chalk.cyan("\nMatched Error Lines:"));
            for (const h of result.hints) {
              console.log(`  ${h}`);
            }
          }
          return;
        }

        if (!isJsonOutput(cmd)) {
          console.log(chalk.blue(`Requesting AI diagnosis for run ${runId}, stage ${stageName}...`));
        }
        const res = await client.diagnoseStage(runId, stageName);
        if (isJsonOutput(cmd)) {
          printJson(res);
          return;
        }

        const diagnosis = res.diagnosis ?? res.actionDetails ?? null;
        const recovery = res.recoveryDecision ?? (res.action ? res : null);

        console.log(chalk.bold("\nAI Diagnosis Result:"));
        if (res.provider || res.model) {
          console.log(chalk.gray(`Provider: ${res.provider || "-"} / ${res.model || "-"}`));
        }

        if (diagnosis) {
          if (diagnosis.category) {
            console.log(chalk.cyan(`\nCategory:       `) + diagnosis.category);
          }
          if (diagnosis.confidence !== undefined) {
            console.log(chalk.cyan(`Confidence:     `) + `${diagnosis.confidence}%`);
          }
          if (diagnosis.summary) {
            console.log(chalk.cyan(`Summary:        `) + diagnosis.summary);
          }
          if (diagnosis.probableCause) {
            console.log(chalk.cyan(`Probable Cause: `) + diagnosis.probableCause);
          }
          if (diagnosis.explanation) {
            console.log(chalk.cyan(`Explanation:    `) + diagnosis.explanation);
          }
          if (Array.isArray(diagnosis.suggestedActions) && diagnosis.suggestedActions.length > 0) {
            console.log(chalk.cyan(`\nSuggested Actions:`));
            for (const a of diagnosis.suggestedActions) {
              console.log(`  - ${a}`);
            }
          }
          if (Array.isArray(diagnosis.commands) && diagnosis.commands.length > 0) {
            console.log(chalk.cyan(`\nSuggested Commands:`));
            for (const c of diagnosis.commands) {
              console.log(`  \$ ${chalk.yellow(c)}`);
            }
          }
        } else {
          console.log(chalk.yellow("\nNo structured diagnosis returned."));
        }

        if (recovery) {
          console.log(chalk.bold("\nRecovery Plan:"));
          console.log(`  Action: ${chalk.green(String(recovery.action || "none").toUpperCase())}`);
          if (recovery.command) {
            console.log(`  Command: ${chalk.yellow(recovery.command)}`);
          }
          if (recovery.reason) {
            console.log(`  Reason:  ${recovery.reason}`);
          }
        }
      } catch (err) {
        handleCliError("Failed to diagnose stage", err);
      }
    });

  program
    .command("history")
    .description("View AI remediation history")
    .option("-p, --pipeline <id>", "Filter by pipeline ID")
    .option("--page <number>", "Page number", "1")
    .option("--limit <number>", "Number of records to show", "20")
    .action(async (options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        const res = await client.getAiHistory(
          options.pipeline,
          Number(options.page),
          Number(options.limit),
        );

        if (isJsonOutput(cmd)) {
          printJson(res);
          return;
        }

        const historyList = res.history || [];
        if (historyList.length === 0) {
          console.log(chalk.yellow("No remediation history found."));
          return;
        }

        console.log(chalk.bold("OdinRun AI Remediation History:\n"));
        for (const record of historyList) {
          console.log(chalk.cyan(`ID: ${record.id}`) + ` - ${formatTimestamp(record.createdAt)}`);
          console.log(`  Fingerprint: ${record.failureFingerprint}`);
          console.log(
            `  Pipeline: ${record.failureContext?.pipelineId} | Stage: ${record.failureContext?.stageName}`,
          );
          console.log(
            `  Model: ${record.provider}/${record.model} (${record.latencyMs}ms, ${record.tokenCount} tokens)`,
          );

          const action = record.recoveryDecision?.action || "none";
          const command = record.recoveryDecision?.command
            ? ` (${record.recoveryDecision.command})`
            : "";
          console.log(`  Decision: ${chalk.green(action)}${command}`);

          const execStatus = record.isExecuted
            ? record.isSuccessful
              ? chalk.green("SUCCESS")
              : chalk.red("FAILED")
            : chalk.yellow("PENDING/SKIPPED");
          console.log(`  Status: ${execStatus}\n`);
        }
      } catch (err) {
        handleCliError("Failed to fetch AI history", err);
      }
    });
}
