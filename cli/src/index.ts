#!/usr/bin/env node
import { Command } from "commander";
import chalk from "chalk";
import { config } from "dotenv";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import { PipelineClient } from "./client.js";

// Load environment variables
config();

// Fallback to CLI's internal .env if API key is still missing
if (!process.env.PIPELINEOS_API_KEY) {
  const __dirname = dirname(fileURLToPath(import.meta.url));
  const cliEnvPath = join(__dirname, "../.env");
  if (fs.existsSync(cliEnvPath)) {
    config({ path: cliEnvPath });
  }
}

const program = new Command();
const client = new PipelineClient();

program
  .name("pos")
  .description("PipelineOS Command Line Interface")
  .version("1.0.0");

// --- Rules Commands ---

const rules = program.command("rules").description("Manage remediation rules");

rules
  .command("list")
  .description("List all remediation rules")
  .option("-p, --pipeline <id>", "Filter by pipeline ID")
  .action(async (options) => {
    try {
      const res = await client.listRules(options.pipeline);
      const rulesList = res.rules || [];
      if (rulesList.length === 0) {
        console.log(chalk.yellow("No remediation rules found."));
        return;
      }
      
      console.log(chalk.bold("PipelineOS Remediation Rules:\n"));
      rulesList.forEach((rule: any) => {
        console.log(chalk.cyan(`ID: ${rule.id}`) + (rule.name ? ` - ${rule.name}` : ""));
        console.log(`  Stage: ${rule.match?.stageName || 'Any'}`);
        console.log(`  Action: ${rule.action?.type || 'unknown'}`);
        if (rule.stats) {
          console.log(`  Stats: ${rule.stats.attempts} attempts, ${rule.stats.saves} saves`);
        }
        console.log("");
      });
    } catch (err: any) {
      console.error(chalk.red(`Failed to list rules: ${err.message}`));
      process.exit(1);
    }
  });

rules
  .command("add")
  .description("Add a new remediation rule")
  .requiredOption("--name <name>", "Name of the rule")
  .requiredOption("--stage <stagePattern>", "Regex pattern to match stage names")
  .requiredOption("--action <actionType>", "Type of recovery action (e.g., retry)")
  .option("--stderr <stderrContains...>", "Match strings in stderr")
  .option("--exit-code <exitCodes...>", "Match exit codes")
  .option("--max-retries <number>", "Max retries for retry action")
  .option("--command <cmd>", "Command to execute for command action")
  .option("--cleanup-command <cmd>", "Command to execute for cleanup action")
  .action(async (options) => {
    try {
      const ruleDef = {
        name: options.name,
        match: {
          stageName: options.stage,
          stderrContains: options.stderr || [],
          exitCodes: options.exitCode ? options.exitCode.map(Number) : [],
        },
        action: {
          type: options.action,
          maxAttempts: options.maxRetries ? Number(options.maxRetries) : 3,
          backoffSeconds: 0,
          command: options.command,
          cleanupCommand: options.cleanupCommand,
        },
      };
      const res = await client.addRule(ruleDef);
      console.log(chalk.green(`Successfully added rule: ${res.id}`));
    } catch (err: any) {
      console.error(chalk.red(`Failed to add rule: ${err.message}`));
      process.exit(1);
    }
  });

rules
  .command("rm <id>")
  .description("Remove a remediation rule by ID")
  .action(async (id) => {
    try {
      await client.deleteRule(id);
      console.log(chalk.green(`Successfully removed rule: ${id}`));
    } catch (err: any) {
      console.error(chalk.red(`Failed to remove rule: ${err.message}`));
      process.exit(1);
    }
  });

// --- Runs Commands ---

const runs = program.command("runs").description("Inspect and list pipeline runs");

runs
  .command("ls")
  .description("List recent runs")
  .option("--page <number>", "Page number", "1")
  .option("--limit <number>", "Number of runs to show", "20")
  .action(async (options) => {
    try {
      const res = await client.listRuns(Number(options.page), Number(options.limit));
      const runsList = res.items || [];
      if (runsList.length === 0) {
        console.log(chalk.yellow("No runs found."));
        return;
      }

      console.log(chalk.bold("Recent Pipeline Runs:\n"));
      runsList.forEach((run: any) => {
        const color = run.status === "success" ? chalk.green : run.status === "failed" ? chalk.red : chalk.yellow;
        console.log(`${color(run.status.toUpperCase().padEnd(10))} ${run.id} (${run.pipelineId}) - Commit: ${run.commitSha?.slice(0,7)}`);
      });
    } catch (err: any) {
      console.error(chalk.red(`Failed to list runs: ${err.message}`));
      process.exit(1);
    }
  });

runs
  .command("inspect <id>")
  .description("Inspect a specific run in detail")
  .action(async (id) => {
    try {
      const run = await client.inspectRun(id);
      console.log(chalk.bold(`Run ID: ${run.id}`));
      console.log(`Pipeline: ${run.pipelineId}`);
      console.log(`Status: ${run.status}`);
      console.log(`Trigger: ${run.triggerReason}`);
      console.log(`Commit: ${run.commitSha}`);
      
      if (run.stages && run.stages.length > 0) {
        console.log(chalk.bold("\nStages:"));
        run.stages.forEach((stage: any) => {
          const color = stage.status === "success" ? chalk.green : stage.status === "failed" ? chalk.red : chalk.yellow;
          console.log(`  ${color(stage.status.toUpperCase().padEnd(10))} ${stage.name}`);
        });
      }
    } catch (err: any) {
      console.error(chalk.red(`Failed to inspect run: ${err.message}`));
      process.exit(1);
    }
  });

program
  .command("diagnose <runId> <stageName>")
  .description("Fetch an AI diagnosis and suggested recovery for a failed stage")
  .action(async (runId, stageName) => {
    try {
      console.log(chalk.blue(`Requesting AI diagnosis for run ${runId}, stage ${stageName}...`));
      const decision = await client.diagnoseStage(runId, stageName);
      
      console.log(chalk.bold("\nAI Diagnosis Result:"));
      
      if (decision.actionDetails?.category) {
        console.log(chalk.cyan(`\nCategory: `) + decision.actionDetails.category);
        console.log(chalk.cyan(`Confidence: `) + decision.actionDetails.confidence + "%");
        console.log(chalk.cyan(`Summary: `) + decision.actionDetails.summary);
        console.log(chalk.cyan(`Probable Cause: `) + decision.actionDetails.probableCause);
        console.log(chalk.cyan(`Explanation: `) + decision.actionDetails.explanation);
      }

      console.log(chalk.bold("\nRecovery Plan:"));
      console.log(`Action: ${chalk.green(decision.action.toUpperCase())}`);
      if (decision.command) {
        console.log(`Command: ${chalk.yellow(decision.command)}`);
      }
      if (decision.actionDetails?.suggestedActions?.length > 0) {
        console.log(chalk.cyan(`\nSuggested Actions: `));
        decision.actionDetails.suggestedActions.forEach((a: string) => console.log(`  - ${a}`));
      }

    } catch (err: any) {
      console.error(chalk.red(`Failed to diagnose stage: ${err.message}`));
      process.exit(1);
    }
  });

program
  .command("history")
  .description("View the AI Remediation History")
  .option("-p, --pipeline <id>", "Filter by pipeline ID")
  .option("--page <number>", "Page number", "1")
  .option("--limit <number>", "Number of records to show", "20")
  .action(async (options) => {
    try {
      const res = await client.getAiHistory(options.pipeline, Number(options.page), Number(options.limit));
      const historyList = res.history || [];
      if (historyList.length === 0) {
        console.log(chalk.yellow("No remediation history found."));
        return;
      }
      
      console.log(chalk.bold("PipelineOS AI Remediation History:\n"));
      historyList.forEach((record: any) => {
        console.log(chalk.cyan(`ID: ${record.id}`) + ` - ${record.createdAt}`);
        console.log(`  Fingerprint: ${record.failureFingerprint}`);
        console.log(`  Pipeline: ${record.failureContext?.pipelineId} | Stage: ${record.failureContext?.stageName}`);
        console.log(`  Model: ${record.provider}/${record.model} (${record.latencyMs}ms, ${record.tokenCount} tokens)`);
        
        const action = record.recoveryDecision?.action || "none";
        const command = record.recoveryDecision?.command ? ` (${record.recoveryDecision.command})` : "";
        console.log(`  Decision: ${chalk.green(action)}${command}`);
        
        const execStatus = record.isExecuted ? (record.isSuccessful ? chalk.green("SUCCESS") : chalk.red("FAILED")) : chalk.yellow("PENDING/SKIPPED");
        console.log(`  Status: ${execStatus}`);
        console.log("");
      });
    } catch (err: any) {
      console.error(chalk.red(`Failed to fetch history: ${err.message}`));
      process.exit(1);
    }
  });

program.parse();
