import type { Command } from "commander";
import { style as chalk } from "../style.js";
import { createClientFromCommand, handleCliError, isJsonOutput, printJson } from "../context.js";
import { colorStatus, formatTimestamp } from "../formatters.js";

export function registerRunnerCommands(program: Command): void {
  const runners = program.command("runners").description("Manage execution runners");

  runners
    .command("list")
    .alias("ls")
    .description("List all registered runners")
    .action(async (_options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        const res = await client.listRunners();

        if (isJsonOutput(cmd)) {
          printJson(res);
          return;
        }

        const runnerList = res.runners || [];
        if (runnerList.length === 0) {
          console.log(chalk.yellow("No runners found."));
          return;
        }

        console.log(chalk.bold("OdinRun Runners:\n"));
        for (const runner of runnerList) {
          const statusText = runner.isStale ? "offline" : runner.status;
          const staleSuffix = runner.isStale ? chalk.gray(" (stale)") : "";
          console.log(chalk.cyan(`ID: ${runner.runnerId}`) + ` - ${runner.hostname || "unknown"}`);
          console.log(`  Status: ${colorStatus(statusText)}${staleSuffix}`);
          console.log(`  Platform: ${runner.platform || "-"} ${runner.architecture || ""}`);
          console.log(`  Load: ${runner.activeRuns || 0} / ${runner.maxConcurrentRuns || 1}`);
          console.log(`  Last Heartbeat: ${formatTimestamp(runner.lastHeartbeatAt)}`);
          console.log("");
        }
      } catch (err) {
        handleCliError("Failed to list runners", err);
      }
    });

  runners
    .command("drain <id>")
    .description("Drain a runner to prevent new jobs from being scheduled")
    .action(async (id, _options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        await client.drainRunner(id);
        if (isJsonOutput(cmd)) {
          printJson({ draining: true, runnerId: id });
          return;
        }
        console.log(chalk.green(`✓ Successfully initiated drain for runner: ${id}`));
      } catch (err) {
        handleCliError("Failed to drain runner", err);
      }
    });
}
