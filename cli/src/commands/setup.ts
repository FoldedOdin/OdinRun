import fs from "node:fs";
import type { Command } from "commander";
import { style as chalk } from "../style.js";
import { createClientFromCommand, handleCliError, isJsonOutput, printJson } from "../context.js";

export function registerSetupCommands(program: Command): void {
  const setup = program.command("setup").description("Inspect setup status and initialize projects");

  setup
    .command("status")
    .description("Check onboarding and GitHub configuration status")
    .action(async (_options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        const status = await client.getSetupStatus();
        if (isJsonOutput(cmd)) {
          printJson(status);
          return;
        }

        console.log(chalk.bold("OdinRun Setup Status:\n"));
        console.log(
          `  Setup Complete:     ${status.setupComplete ? chalk.green("YES") : chalk.yellow("NO")}`,
        );
        console.log(
          `  Pipelines Configured: ${status.hasPipelines ? chalk.green("YES") : chalk.yellow("NO")}`,
        );
        console.log(
          `  GitHub Configured:  ${status.isGithubConfigured ? chalk.green("YES") : chalk.yellow("NO")}`,
        );
      } catch (err) {
        handleCliError("Failed to fetch setup status", err);
      }
    });

  setup
    .command("init <repoUrl>")
    .description("Detect project type, preview generated .odinrun.yml, and optionally register it")
    .option("-b, --branch <branch>", "Default branch", "main")
    .option("-w, --write [path]", "Write generated YAML to a local file (default: .odinrun.yml)")
    .option("--commit", "Register the pipeline in OdinRun and queue an initial run")
    .action(async (repoUrl, options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        const result = await client.initializeProject(repoUrl, options.branch);

        let writtenPath: string | null = null;
        if (options.write) {
          const outPath = typeof options.write === "string" ? options.write : ".odinrun.yml";
          writtenPath = outPath;
          fs.writeFileSync(outPath, result.yamlPreview, "utf-8");
        }

        let commitResult: unknown = null;
        if (options.commit) {
          commitResult = await client.commitSetupYaml(repoUrl, result.yamlPreview);
        }

        if (isJsonOutput(cmd)) {
          printJson({ ...result, writtenPath, committed: commitResult });
          return;
        }

        console.log(chalk.bold("Detected Project Context:\n"));
        console.log(JSON.stringify(result.context, null, 2));
        console.log(chalk.bold("\nGenerated Pipeline YAML:\n"));
        console.log(chalk.gray(result.yamlPreview));

        if (writtenPath) {
          console.log(chalk.green(`\n✓ Wrote pipeline config to ${writtenPath}`));
        }
        if (commitResult && typeof commitResult === "object" && "pipelineId" in commitResult) {
          console.log(
            chalk.green(
              `\n✓ Registered pipeline ${(commitResult as { pipelineId: string }).pipelineId} and queued initial run`,
            ),
          );
        }
      } catch (err) {
        handleCliError("Failed to initialize project", err);
      }
    });
}
