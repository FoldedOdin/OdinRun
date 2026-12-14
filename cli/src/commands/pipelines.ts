import fs from "node:fs";
import type { Command } from "commander";
import { style as chalk } from "../style.js";
import {
  createClientFromCommand,
  handleCliError,
  isJsonOutput,
  printJson,
  promptLine,
} from "../context.js";
import { formatTimestamp } from "../formatters.js";

export function registerPipelineCommands(
  program: Command,
  watchRunFn: (cmd: Command, runId: string) => Promise<void>,
): void {
  const pipelines = program
    .command("pipelines")
    .alias("repos")
    .description("Manage connected repositories, triggers, and pipeline secrets");

  pipelines
    .command("list")
    .alias("ls")
    .description("List all connected pipelines")
    .action(async (_options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        const list = await client.listPipelines();

        if (isJsonOutput(cmd)) {
          printJson(list);
          return;
        }

        if (!Array.isArray(list) || list.length === 0) {
          console.log(chalk.yellow("No pipelines connected."));
          return;
        }

        console.log(chalk.bold("Connected Pipelines:\n"));
        for (const p of list) {
          console.log(
            `${chalk.cyan(p.pipelineId)}  ref: ${p.refSha?.slice(0, 7) || "-"}  updated: ${formatTimestamp(p.updatedAt)}`,
          );
        }
      } catch (err) {
        handleCliError("Failed to list pipelines", err);
      }
    });

  pipelines
    .command("add <pipelineId>")
    .description("Connect a repository (e.g. owner/repo or GitHub URL)")
    .option("--webhook-url <url>", "Webhook URL (defaults to <api-url>/api/webhooks/github)")
    .option("--auto-webhook", "Attempt to create the webhook on GitHub via PAT", false)
    .action(async (pipelineId, options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        const webhookUrl =
          typeof options.webhookUrl === "string" && options.webhookUrl.trim() !== ""
            ? options.webhookUrl.trim()
            : `${client.getBaseUrl()}/api/webhooks/github`;

        const res = await client.addPipeline({
          pipelineId,
          webhookUrl,
          autoConfigureWebhook: Boolean(options.autoWebhook),
        });

        if (isJsonOutput(cmd)) {
          printJson(res);
          return;
        }

        console.log(chalk.green(`✓ Connected pipeline: ${res.pipelineId}`));
        if (res.warning) {
          console.log(chalk.yellow(`Warning: ${res.warning}`));
        }
      } catch (err) {
        handleCliError("Failed to add pipeline", err);
      }
    });

  pipelines
    .command("rm <pipelineId>")
    .alias("delete")
    .description("Remove a connected pipeline")
    .action(async (pipelineId, _options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        await client.deletePipeline(pipelineId);
        if (isJsonOutput(cmd)) {
          printJson({ deleted: true, pipelineId });
          return;
        }
        console.log(chalk.green(`✓ Removed pipeline: ${pipelineId}`));
      } catch (err) {
        handleCliError("Failed to remove pipeline", err);
      }
    });

  pipelines
    .command("trigger <pipelineId>")
    .description("Trigger a manual run for a pipeline")
    .option("-b, --branch <branch>", "Branch name", "manual-trigger")
    .option("-c, --commit <sha>", "Explicit commit SHA (skips GitHub latest commit lookup)")
    .option("--file <path>", "Local .odinrun.yml / .pipelineos.yml file to run")
    .option("-f, --follow", "Stream live logs until the run finishes", false)
    .action(async (pipelineId, options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        const rawYaml =
          typeof options.file === "string" ? fs.readFileSync(options.file, "utf-8") : undefined;

        const run = await client.triggerPipeline(pipelineId, {
          branch: options.branch,
          commitSha: options.commit,
          rawYaml,
        });

        const runId = run.id || run._id;
        if (isJsonOutput(cmd) && !options.follow) {
          printJson(run);
          return;
        }

        console.log(chalk.green(`✓ Queued run ${runId} for ${pipelineId}`));
        if (options.follow && runId) {
          await watchRunFn(cmd, runId);
        }
      } catch (err) {
        handleCliError("Failed to trigger pipeline", err);
      }
    });

  // --- Pipeline-scoped Secrets ---
  const pSecrets = pipelines
    .command("secrets")
    .description("Manage secrets scoped to a specific pipeline");

  pSecrets
    .command("list <pipelineId>")
    .alias("ls")
    .description("List secret keys for a pipeline")
    .action(async (pipelineId, _options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        const list = await client.listPipelineSecrets(pipelineId);
        if (isJsonOutput(cmd)) {
          printJson(list);
          return;
        }
        if (!Array.isArray(list) || list.length === 0) {
          console.log(chalk.yellow(`No secrets configured for ${pipelineId}.`));
          return;
        }
        console.log(chalk.bold(`Secrets for ${pipelineId}:\n`));
        for (const s of list) {
          console.log(`  ${chalk.cyan(s.key)} = ${s.value || "***"} (${formatTimestamp(s.createdAt)})`);
        }
      } catch (err) {
        handleCliError("Failed to list pipeline secrets", err);
      }
    });

  pSecrets
    .command("set <pipelineId> <key> [value]")
    .description("Set a secret for a pipeline")
    .action(async (pipelineId, key, value, _options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        let secretValue = value;
        if (secretValue === undefined) {
          secretValue = await promptLine(`Enter value for ${key}: `);
        }
        await client.setPipelineSecrets(pipelineId, { [key]: secretValue });
        if (isJsonOutput(cmd)) {
          printJson({ updated: true, pipelineId, key });
          return;
        }
        console.log(chalk.green(`✓ Set secret ${key} for ${pipelineId}`));
      } catch (err) {
        handleCliError("Failed to set pipeline secret", err);
      }
    });

  pSecrets
    .command("rm <pipelineId> <key>")
    .alias("delete")
    .description("Delete a pipeline secret")
    .action(async (pipelineId, key, _options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        await client.deletePipelineSecret(pipelineId, key);
        if (isJsonOutput(cmd)) {
          printJson({ deleted: true, pipelineId, key });
          return;
        }
        console.log(chalk.green(`✓ Removed secret ${key} from ${pipelineId}`));
      } catch (err) {
        handleCliError("Failed to remove pipeline secret", err);
      }
    });
}
