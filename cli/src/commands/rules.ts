import type { Command } from "commander";
import { style as chalk } from "../style.js";
import { createClientFromCommand, handleCliError, isJsonOutput, printJson } from "../context.js";

export function registerRuleCommands(program: Command): void {
  const rules = program.command("rules").description("Manage auto-remediation rules");

  rules
    .command("list")
    .alias("ls")
    .description("List all remediation rules")
    .option("-p, --pipeline <id>", "Filter by pipeline ID")
    .action(async (options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        const res = await client.listRules(options.pipeline);

        if (isJsonOutput(cmd)) {
          printJson(res);
          return;
        }

        const rulesList = res.rules || [];
        if (rulesList.length === 0) {
          console.log(chalk.yellow("No remediation rules found."));
          return;
        }

        console.log(chalk.bold("OdinRun Remediation Rules:\n"));
        for (const rule of rulesList) {
          const state = rule.enabled === false ? chalk.gray(" [disabled]") : "";
          console.log(
            chalk.cyan(`ID: ${rule.id}`) + (rule.name ? ` - ${rule.name}` : "") + state,
          );
          console.log(`  Pipeline: ${rule.match?.pipelineId || "Any"} | Stage: ${rule.match?.stageName || "Any"} | Priority: ${rule.priority ?? 100}`);
          console.log(`  Action: ${rule.action?.type || "unknown"} (maxAttempts: ${rule.action?.maxAttempts ?? "-"})`);
          if (rule.stats) {
            console.log(
              `  Stats: ${rule.stats.attempts} attempts, ${rule.stats.saves} saves, ${rule.stats.failures ?? 0} failures`,
            );
          }
          console.log("");
        }
      } catch (err) {
        handleCliError("Failed to list rules", err);
      }
    });

  rules
    .command("add")
    .description("Add a new remediation rule")
    .requiredOption("--name <name>", "Name of the rule")
    .requiredOption("--stage <stagePattern>", "Regex pattern to match stage names")
    .requiredOption("--action <actionType>", "Type of recovery action (retry, command, cleanup)")
    .option("-p, --pipeline <id>", "Restrict rule to a specific pipeline ID")
    .option("--stderr <stderrContains...>", "Match strings in stderr")
    .option("--pattern <patterns...>", "Regex patterns to match in logs")
    .option("--hint <hints...>", "Substrings to match in diagnosis hints")
    .option("--exit-code <exitCodes...>", "Match exit codes")
    .option("--max-retries <number>", "Max attempts for action")
    .option("--backoff <seconds>", "Backoff delay in seconds", "0")
    .option("--priority <number>", "Rule evaluation priority (lower runs first)", "100")
    .option("--command <cmd>", "Command to execute for command action")
    .option("--cleanup-command <cmd>", "Command to execute for cleanup action")
    .option("--disabled", "Create rule in disabled state", false)
    .action(async (options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        const ruleDef = {
          name: options.name,
          enabled: !options.disabled,
          priority: Number(options.priority),
          match: {
            pipelineId: options.pipeline || null,
            stageName: options.stage,
            anyPatterns: options.pattern || [],
            anyHintSubstrings: options.hint || [],
            stderrContains: options.stderr || [],
            exitCodes: options.exitCode ? options.exitCode.map(Number) : [],
          },
          action: {
            type: options.action,
            maxAttempts: options.maxRetries ? Number(options.maxRetries) : 3,
            backoffSeconds: Number(options.backoff),
            command: options.command,
            cleanupCommand: options.cleanupCommand,
          },
        };
        const res = await client.addRule(ruleDef);
        if (isJsonOutput(cmd)) {
          printJson(res);
          return;
        }
        console.log(chalk.green(`✓ Successfully added rule: ${res.id}`));
      } catch (err) {
        handleCliError("Failed to add rule", err);
      }
    });

  rules
    .command("rm <id>")
    .alias("delete")
    .description("Remove a remediation rule by ID")
    .action(async (id, _options, cmd) => {
      try {
        const client = createClientFromCommand(cmd);
        await client.deleteRule(id);
        if (isJsonOutput(cmd)) {
          printJson({ deleted: true, id });
          return;
        }
        console.log(chalk.green(`✓ Successfully removed rule: ${id}`));
      } catch (err) {
        handleCliError("Failed to remove rule", err);
      }
    });
}
