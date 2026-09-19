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
if (!process.env.ODINRUN_API_KEY && !process.env.PIPELINEOS_API_KEY) {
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
  .description("OdinRun Command Line Interface")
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

// --- Runners Commands ---

const runners = program.command("runners").description("Manage execution runners");

runners
  .command("list")
  .alias("ls")
  .description("List all registered runners")
  .action(async () => {
    try {
      const res = await client.listRunners();
      const runnerList = res.runners || [];
      if (runnerList.length === 0) {
        console.log(chalk.yellow("No runners found."));
        return;
      }

      console.log(chalk.bold("PipelineOS Runners:\n"));
      runnerList.forEach((runner: any) => {
        const isOnline = runner.status === "online" && !runner.isStale;
        const color = isOnline ? chalk.green : runner.status === "draining" ? chalk.yellow : chalk.gray;
        const statusText = runner.isStale ? "offline (stale)" : runner.status;
        
        console.log(chalk.cyan(`ID: ${runner.runnerId}`) + ` - ${runner.hostname || "unknown"}`);
        console.log(`  Status: ${color(statusText.toUpperCase())}`);
        console.log(`  Platform: ${runner.platform} ${runner.architecture}`);
        console.log(`  Load: ${runner.activeRuns || 0} / ${runner.maxConcurrentRuns || 1}`);
        console.log(`  Last Heartbeat: ${new Date(runner.lastHeartbeatAt).toLocaleString()}`);
        console.log("");
      });
    } catch (err: any) {
      console.error(chalk.red(`Failed to list runners: ${err.message}`));
      process.exit(1);
    }
  });

runners
  .command("drain <id>")
  .description("Drain a runner to prevent new jobs from being scheduled")
  .action(async (id) => {
    try {
      await client.drainRunner(id);
      console.log(chalk.green(`Successfully initiated drain for runner: ${id}`));
    } catch (err: any) {
      console.error(chalk.red(`Failed to drain runner: ${err.message}`));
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

// --- DX Commands (PIP-40) ---

program
  .command("init")
  .description("Initialize PipelineOS CLI configuration")
  .action(async () => {
    const rl = (await import("readline")).createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    const question = (query: string): Promise<string> => 
      new Promise(resolve => rl.question(query, resolve));

    console.log(chalk.bold.cyan("Welcome to PipelineOS CLI Initialization\n"));

    const defaultUrl = "http://localhost:3001";
    const answerUrl = await question(`PipelineOS API URL [${defaultUrl}]: `);
    const apiUrl = answerUrl.trim() || defaultUrl;

    const answerKey = await question(`PipelineOS API Key (optional): `);
    const apiKey = answerKey.trim();

    rl.close();

    const __dirname = dirname(fileURLToPath(import.meta.url));
    const cliEnvPath = join(__dirname, "../.env");
    
    const envContent = `PIPELINEOS_URL=${apiUrl}\n${apiKey ? `PIPELINEOS_API_KEY=${apiKey}\n` : ''}`;
    fs.writeFileSync(cliEnvPath, envContent);

    console.log(chalk.green(`\n✓ Configuration saved to ${cliEnvPath}`));
    console.log(`Try running ${chalk.yellow("pos doctor")} to verify your connection.`);
  });

program
  .command("doctor")
  .description("Check system health and diagnostics")
  .action(async () => {
    try {
      console.log(chalk.cyan("Running diagnostics..."));
      const health = await client.getHealth();
      
      console.log(chalk.bold("\n🩺 PipelineOS Health Check\n"));
      
      const overall = health.status === "up" ? chalk.green("UP") : health.status === "degraded" ? chalk.yellow("DEGRADED") : chalk.red("DOWN");
      console.log(`System Status: ${overall}\n`);
      
      console.log(chalk.bold("Components:"));
      
      const formatStatus = (s: string) => s === "up" || s === "configured" ? chalk.green(s.toUpperCase()) : s === "degraded" ? chalk.yellow(s.toUpperCase()) : chalk.red(s.toUpperCase());
      
      console.log(`  API:         ${formatStatus("up")}`);
      console.log(`  Database:    ${formatStatus(health.components?.database?.status || "down")} (${health.components?.database?.provider || "unknown"})`);
      console.log(`  Queue:       ${formatStatus(health.components?.queue?.status || "up")} (${health.components?.queue?.provider || "unknown"})`);
      console.log(`  Runners:     ${formatStatus(health.components?.runners?.status || "down")} (${health.components?.runners?.activeCount || 0} active)`);
      console.log(`  GitHub App:  ${formatStatus(health.components?.githubApp?.status || "not_configured")}`);
      
      if (health.status !== "up") {
        console.log(chalk.yellow("\n⚠️ System is not fully operational. Check the components marked DOWN or DEGRADED."));
      } else {
        console.log(chalk.green("\n✓ All systems operational."));
      }
      
    } catch (err: any) {
      console.error(chalk.red(`\n❌ Failed to connect to PipelineOS: ${err.message}`));
      console.log(`Run ${chalk.yellow("pos init")} to configure your API URL.`);
      process.exit(1);
    }
  });

program.parse();
