import fs from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Command } from "commander";
import chalk from "chalk";
import {
  createClientFromCommand,
  handleCliError,
  isJsonOutput,
  printJson,
  promptLine,
} from "../context.js";
import { colorStatus } from "../formatters.js";

export function registerSystemCommands(program: Command): void {
  program
    .command("init")
    .description("Initialize OdinRun CLI configuration")
    .option("--url <url>", "OdinRun API URL")
    .option("--api-key <key>", "API key / INTERNAL_API_KEY")
    .option("--env-file <path>", "Target .env file path")
    .action(async (options, cmd) => {
      try {
        let apiUrl = typeof options.url === "string" ? options.url.trim() : "";
        let apiKey = typeof options.apiKey === "string" ? options.apiKey.trim() : "";

        if (!apiUrl) {
          console.log(chalk.bold.cyan("Welcome to OdinRun CLI Initialization\n"));
          const defaultUrl = "http://localhost:3001";
          const answerUrl = await promptLine(`OdinRun API URL [${defaultUrl}]: `);
          apiUrl = answerUrl.trim() || defaultUrl;
        }

        if (options.apiKey === undefined && !apiKey) {
          const answerKey = await promptLine(`OdinRun API Key / INTERNAL_API_KEY (optional): `);
          apiKey = answerKey.trim();
        }

        const __dirname = dirname(fileURLToPath(import.meta.url));
        const defaultEnvPath = join(__dirname, "../.env");
        const cliEnvPath =
          typeof options.envFile === "string" && options.envFile.trim() !== ""
            ? options.envFile.trim()
            : defaultEnvPath;

        const lines = [`ODINRUN_URL=${apiUrl}`, `PIPELINEOS_URL=${apiUrl}`];
        if (apiKey) {
          lines.push(`ODINRUN_API_KEY=${apiKey}`);
          lines.push(`PIPELINEOS_API_KEY=${apiKey}`);
        }
        fs.writeFileSync(cliEnvPath, `${lines.join("\n")}\n`);

        if (isJsonOutput(cmd)) {
          printJson({ saved: true, path: cliEnvPath, apiUrl, hasApiKey: Boolean(apiKey) });
          return;
        }

        console.log(chalk.green(`\n✓ Configuration saved to ${cliEnvPath}`));
        console.log(`Try running ${chalk.yellow("pos doctor")} to verify your connection.`);
      } catch (err) {
        handleCliError("Failed to initialize CLI configuration", err);
      }
    });

  program
    .command("doctor")
    .description("Check system health and diagnostics")
    .action(async (_options, cmd) => {
      const client = createClientFromCommand(cmd);
      try {
        const health = await client.getHealth();

        if (isJsonOutput(cmd)) {
          printJson(health);
          return;
        }

        console.log(chalk.cyan(`Checking ${client.getBaseUrl()}...`));
        console.log(chalk.bold("\nOdinRun Health Check\n"));
        console.log(`System Status: ${colorStatus(health.status)}\n`);

        console.log(chalk.bold("Components:"));
        console.log(`  API:         ${colorStatus("up")}`);
        console.log(
          `  Database:    ${colorStatus(health.components?.database?.status || "down")} (${health.components?.database?.provider || "unknown"})`,
        );
        console.log(
          `  Queue:       ${colorStatus(health.components?.queue?.status || "up")} (${health.components?.queue?.provider || "unknown"})`,
        );
        console.log(
          `  Runners:     ${colorStatus(health.components?.runners?.status || "down")} (${health.components?.runners?.activeCount || 0} active)`,
        );
        console.log(
          `  GitHub App:  ${colorStatus(health.components?.githubApp?.status || "not_configured")}`,
        );

        if (health.status !== "up") {
          console.log(
            chalk.yellow(
              "\nWarning: System is not fully operational. Check components marked DOWN or DEGRADED.",
            ),
          );
        } else {
          console.log(chalk.green("\n✓ All systems operational."));
        }
      } catch (err: any) {
        const detail = err?.cause?.code || err?.code || err?.message || "connection failed";
        if (isJsonOutput(cmd)) {
          printJson({ status: "down", apiUrl: client.getBaseUrl(), error: String(detail) });
          process.exit(1);
        }
        console.error(
          chalk.red(`\nFailed to connect to OdinRun API at ${client.getBaseUrl()} (${detail})`),
        );
        console.log(`• Start the headless stack with ${chalk.yellow("./odinrun start")} (or ${chalk.yellow("./odinrun start --local")})`);
        console.log(`• Or run ${chalk.yellow("pos init")} if your API runs at a different URL.`);
        process.exit(1);
      }
    });
}
