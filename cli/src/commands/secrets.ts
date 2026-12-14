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

export function registerSecretCommands(program: Command): void {
  const secrets = program.command("secrets").description("Manage global runtime secrets");

  secrets
    .command("list")
    .alias("ls")
    .description("List configured global secrets")
    .action(async (_options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        const list = await client.listSecrets();

        if (isJsonOutput(cmd)) {
          printJson(list);
          return;
        }

        if (!Array.isArray(list) || list.length === 0) {
          console.log(chalk.yellow("No global secrets found."));
          return;
        }

        console.log(chalk.bold("Global Secrets:\n"));
        for (const s of list) {
          console.log(
            `  ${chalk.cyan(s.id)}  ${chalk.white(s.name)}  updated: ${formatTimestamp(s.updatedAt)}`,
          );
        }
      } catch (err) {
        handleCliError("Failed to list secrets", err);
      }
    });

  secrets
    .command("set <name> [value]")
    .description("Create or update a global secret")
    .option("--stdin", "Read secret value from stdin", false)
    .action(async (name, value, options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        let secretValue = value;
        if (options.stdin) {
          secretValue = fs.readFileSync(0, "utf-8").replace(/\r?\n$/, "");
        } else if (secretValue === undefined) {
          secretValue = await promptLine(`Enter value for ${name}: `);
        }

        const res = await client.upsertSecret(name, secretValue);
        if (isJsonOutput(cmd)) {
          printJson(res);
          return;
        }
        console.log(chalk.green(`✓ Saved secret ${res.name} (ID: ${res.id})`));
      } catch (err) {
        handleCliError("Failed to set secret", err);
      }
    });

  secrets
    .command("rm <id>")
    .alias("delete")
    .description("Delete a global secret by ID")
    .action(async (id, _options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        await client.deleteSecret(id);
        if (isJsonOutput(cmd)) {
          printJson({ deleted: true, id });
          return;
        }
        console.log(chalk.green(`✓ Removed secret: ${id}`));
      } catch (err) {
        handleCliError("Failed to remove secret", err);
      }
    });
}
