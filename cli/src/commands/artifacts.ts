import fs from "node:fs";
import type { Command } from "commander";
import { style as chalk } from "../style.js";
import { createClientFromCommand, handleCliError, isJsonOutput, printJson } from "../context.js";
import { formatBytes } from "../formatters.js";

export function registerArtifactCommands(program: Command): void {
  const artifacts = program.command("artifacts").description("Inspect and download build artifacts");

  artifacts
    .command("list <runId>")
    .alias("ls")
    .description("List artifacts for a pipeline run")
    .action(async (runId, _options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        const list = await client.listRunArtifacts(runId);

        if (isJsonOutput(cmd)) {
          printJson(list);
          return;
        }

        if (!Array.isArray(list) || list.length === 0) {
          console.log(chalk.yellow("No artifacts found."));
          return;
        }

        console.log(chalk.bold(`Artifacts for run ${runId}:\n`));
        for (const art of list) {
          console.log(
            `  ${chalk.cyan(art.id)}  ${art.name}  stage: ${art.stageName}  size: ${formatBytes(art.sizeBytes)}`,
          );
        }
      } catch (err) {
        handleCliError("Failed to list artifacts", err);
      }
    });

  artifacts
    .command("download <runIdOrArtifactId> [artifactName]")
    .description("Download a run artifact (pass <runId> <name>, or --by-id <artifactId>)")
    .option("-o, --out <path>", "Output file path")
    .option("--by-id", "Treat first argument as artifact ID", false)
    .action(async (runIdOrArtifactId, artifactName, options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        let data: Buffer;
        let defaultOut: string;

        if (options.byId) {
          data = await client.downloadArtifactById(runIdOrArtifactId);
          defaultOut = `${runIdOrArtifactId}.tar.gz`;
        } else {
          if (!artifactName) {
            throw new Error("artifactName is required unless --by-id is specified");
          }
          data = await client.downloadRunArtifact(runIdOrArtifactId, artifactName);
          defaultOut = artifactName.endsWith(".tar.gz")
            ? artifactName
            : `${runIdOrArtifactId}_${artifactName}.tar.gz`;
        }

        const outPath = typeof options.out === "string" && options.out ? options.out : defaultOut;
        fs.writeFileSync(outPath, data);

        if (isJsonOutput(cmd)) {
          printJson({ downloaded: true, path: outPath, bytes: data.length });
          return;
        }

        console.log(chalk.green(`✓ Downloaded artifact to ${outPath} (${formatBytes(data.length)})`));
      } catch (err) {
        handleCliError("Failed to download artifact", err);
      }
    });
}
