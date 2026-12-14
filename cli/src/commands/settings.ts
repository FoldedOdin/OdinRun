import type { Command } from "commander";
import { style as chalk } from "../style.js";
import { createClientFromCommand, handleCliError, isJsonOutput, printJson } from "../context.js";

export function registerSettingsCommands(program: Command): void {
  const settings = program
    .command("settings")
    .description("View and update system settings (e.g. github_pat, LLM config)");

  settings
    .command("get [key]")
    .alias("list")
    .description("Display all settings or a specific key")
    .action(async (key, _options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        const all = await client.getSettings();

        if (key) {
          const val = all?.[key];
          if (isJsonOutput(cmd)) {
            printJson({ [key]: val });
            return;
          }
          if (val === undefined) {
            console.log(chalk.yellow(`Setting '${key}' is not set.`));
            return;
          }
          console.log(`${chalk.cyan(key)}: ${typeof val === "string" ? val : JSON.stringify(val)}`);
          return;
        }

        if (isJsonOutput(cmd)) {
          printJson(all);
          return;
        }

        const entries = Object.entries(all || {});
        if (entries.length === 0) {
          console.log(chalk.yellow("No settings configured."));
          return;
        }

        console.log(chalk.bold("System Settings:\n"));
        for (const [k, v] of entries) {
          console.log(`  ${chalk.cyan(k)}: ${typeof v === "string" ? v : JSON.stringify(v)}`);
        }
      } catch (err) {
        handleCliError("Failed to get settings", err);
      }
    });

  settings
    .command("set <key> <value>")
    .description("Set a system setting (e.g. `pos settings set github_pat ghp_...`)")
    .option("--json-value", "Parse <value> as JSON (for booleans, numbers, objects)", false)
    .action(async (key, value, options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        let parsedValue: unknown = value;
        if (options.jsonValue) {
          parsedValue = JSON.parse(value);
        }

        const updated = await client.updateSettings({ [key]: parsedValue });
        if (isJsonOutput(cmd)) {
          printJson(updated);
          return;
        }
        console.log(chalk.green(`✓ Updated setting '${key}'`));
      } catch (err) {
        handleCliError("Failed to update setting", err);
      }
    });
}
