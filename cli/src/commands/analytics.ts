import type { Command } from "commander";
import { style as chalk } from "../style.js";
import { createClientFromCommand, handleCliError, isJsonOutput, printJson } from "../context.js";
import { formatHeatCell } from "../formatters.js";

export function registerAnalyticsCommands(program: Command): void {
  const analytics = program
    .command("analytics")
    .description("View flakiness scores, heatmaps, failure trends, and stage compute costs");

  analytics
    .command("pipelines")
    .description("List pipelines with historical run analytics")
    .action(async (_options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        const res = await client.listAnalyticsPipelines();
        if (isJsonOutput(cmd)) {
          printJson(res);
          return;
        }
        const pipelines: string[] = res.pipelines || [];
        if (pipelines.length === 0) {
          console.log(chalk.yellow("No analytics pipelines found."));
          return;
        }
        console.log(chalk.bold("Pipelines with Run History:\n"));
        for (const p of pipelines) {
          console.log(`  ${chalk.cyan(p)}`);
        }
      } catch (err) {
        handleCliError("Failed to list analytics pipelines", err);
      }
    });

  analytics
    .command("flakiness <pipelineId>")
    .description("Show stage flakiness scores for a pipeline")
    .action(async (pipelineId, _options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        const res = await client.getFlakiness(pipelineId);
        if (isJsonOutput(cmd)) {
          printJson(res);
          return;
        }
        const scores = res.scores || [];
        if (scores.length === 0) {
          console.log(chalk.yellow(`No flakiness data found for ${pipelineId}.`));
          return;
        }
        console.log(chalk.bold(`Flakiness Scores for ${pipelineId}:\n`));
        for (const s of scores) {
          const pct = `${(Number(s.flakeScore || 0) * 100).toFixed(1)}%`;
          const scoreColor =
            s.flakeScore === 0 ? chalk.green(pct) : s.flakeScore < 0.35 ? chalk.yellow(pct) : chalk.red(pct);
          console.log(
            `  ${chalk.white(String(s.stageName).padEnd(20))} score: ${scoreColor.padEnd(16)} passes: ${s.passes}  fails: ${s.fails}  window: ${s.windowSize}`,
          );
        }
      } catch (err) {
        handleCliError("Failed to fetch flakiness scores", err);
      }
    });

  analytics
    .command("heatmap <pipelineId>")
    .description("Render a stage flakiness heatmap over recent days")
    .option("-d, --days <number>", "Number of UTC days (1-30)", "7")
    .action(async (pipelineId, options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        const res = await client.getFlakinessHeatmap(pipelineId, Number(options.days));
        if (isJsonOutput(cmd)) {
          printJson(res);
          return;
        }
        const days: string[] = res.days || [];
        const stages: { stageName: string; cells: (number | null)[] }[] = res.stages || [];
        if (stages.length === 0) {
          console.log(chalk.yellow(`No heatmap data found for ${pipelineId}.`));
          return;
        }

        console.log(chalk.bold(`Flakiness Heatmap for ${pipelineId} (last ${days.length} days):\n`));
        console.log(chalk.gray(`  Range: ${days[0] || "-"} .. ${days[days.length - 1] || "-"}`));
        console.log(
          `  Legend: ${chalk.green("■")} stable  ${chalk.yellow("■")} mild  ${chalk.red("■")} flaky  ${chalk.gray("·")} no runs\n`,
        );
        for (const st of stages) {
          const row = (st.cells || []).map(formatHeatCell).join(" ");
          console.log(`  ${chalk.white(st.stageName.padEnd(20))} ${row}`);
        }
      } catch (err) {
        handleCliError("Failed to fetch flakiness heatmap", err);
      }
    });

  analytics
    .command("trends")
    .description("Show daily pass/failure trends across all pipelines")
    .option("-d, --days <number>", "Number of days (1-90)", "14")
    .action(async (options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        const res = await client.getFailureTrends(Number(options.days));
        if (isJsonOutput(cmd)) {
          printJson(res);
          return;
        }
        const trend = res.trend || [];
        if (trend.length === 0) {
          console.log(chalk.yellow("No trend data available."));
          return;
        }

        console.log(chalk.bold(`Run Trends (last ${res.days} days):\n`));
        for (const pt of trend) {
          const okBar = chalk.green("█".repeat(Math.min(25, pt.successRuns || 0)));
          const failBar = chalk.red("█".repeat(Math.min(25, pt.failedRuns || 0)));
          console.log(
            `  ${pt.day}  total: ${String(pt.totalRuns).padStart(3)}  ok: ${chalk.green(String(pt.successRuns).padStart(3))}  fail: ${chalk.red(String(pt.failedRuns).padStart(3))}  ${okBar}${failBar}`,
          );
        }
      } catch (err) {
        handleCliError("Failed to fetch failure trends", err);
      }
    });

  analytics
    .command("costs <pipelineId>")
    .description("Show estimated compute costs by stage")
    .option("-d, --days <number>", "Lookback window in days", "14")
    .option("-l, --limit <number>", "Max stages to show", "10")
    .action(async (pipelineId, options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        const res = await client.getStageCosts(
          pipelineId,
          Number(options.days),
          Number(options.limit),
        );
        if (isJsonOutput(cmd)) {
          printJson(res);
          return;
        }
        const topStages = res.topStages || [];
        if (topStages.length === 0) {
          console.log(chalk.yellow(`No stage cost records found for ${pipelineId}.`));
          return;
        }

        console.log(chalk.bold(`Top Stage Costs for ${pipelineId} (last ${res.days} days):\n`));
        for (const st of topStages) {
          console.log(
            `  ${chalk.white(String(st.stageName).padEnd(20))} runs: ${String(st.runs).padStart(3)}  total: ${chalk.cyan(`\$${Number(st.totalCostUsd || 0).toFixed(4)}`)}  avg: \$${Number(st.avgCostUsd || 0).toFixed(4)}  max: \$${Number(st.maxCostUsd || 0).toFixed(4)}`,
          );
        }
      } catch (err) {
        handleCliError("Failed to fetch stage costs", err);
      }
    });
}
