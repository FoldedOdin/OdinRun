#!/usr/bin/env node
import { Command } from "commander";
import { config } from "dotenv";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import { registerSystemCommands } from "./commands/system.js";
import { registerSetupCommands } from "./commands/setup.js";
import { registerPipelineCommands } from "./commands/pipelines.js";
import { registerRunCommands, watchRun } from "./commands/runs.js";
import { registerArtifactCommands } from "./commands/artifacts.js";
import { registerSecretCommands } from "./commands/secrets.js";
import { registerSettingsCommands } from "./commands/settings.js";
import { registerRuleCommands } from "./commands/rules.js";
import { registerRunnerCommands } from "./commands/runners.js";
import { registerAnalyticsCommands } from "./commands/analytics.js";
import { registerAiCommands } from "./commands/ai.js";

function loadCliEnvironment(): void {
  // 1. Load .env in current working directory
  config();

  const __dirname = dirname(fileURLToPath(import.meta.url));
  const cliEnvPath = join(__dirname, "../.env");
  const deployEnvPath = join(__dirname, "../../deploy/.env");

  // 2. Fallback to CLI's saved .env
  if (!process.env.ODINRUN_API_KEY && !process.env.PIPELINEOS_API_KEY && fs.existsSync(cliEnvPath)) {
    config({ path: cliEnvPath });
  }

  // 3. Fallback to repo deploy/.env for zero-config local INTERNAL_API_KEY
  if (
    !process.env.ODINRUN_API_KEY &&
    !process.env.PIPELINEOS_API_KEY &&
    !process.env.INTERNAL_API_KEY &&
    fs.existsSync(deployEnvPath)
  ) {
    config({ path: deployEnvPath });
  }
}

loadCliEnvironment();

const program = new Command();

program
  .name("pos")
  .description("OdinRun CLI — headless CI/CD control plane and observability")
  .version("1.0.0")
  .option("-u, --url <url>", "OdinRun API base URL (overrides ODINRUN_URL / PIPELINEOS_URL)")
  .option("-k, --api-key <key>", "API key / INTERNAL_API_KEY")
  .option("--json", "Output raw JSON for scripting", false);

registerSystemCommands(program);
registerSetupCommands(program);
registerPipelineCommands(program, watchRun);
registerRunCommands(program);
registerArtifactCommands(program);
registerSecretCommands(program);
registerSettingsCommands(program);
registerRuleCommands(program);
registerRunnerCommands(program);
registerAnalyticsCommands(program);
registerAiCommands(program);

program.parse();
