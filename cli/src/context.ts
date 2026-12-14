import type { Command } from "commander";
import { style as chalk } from "./style.js";
import { PipelineClient } from "./client.js";

export interface GlobalCliOptions {
  url?: string;
  apiKey?: string;
  json?: boolean;
}

export function getGlobalOptions(cmd: Command): GlobalCliOptions {
  const rootOpts = typeof cmd.optsWithGlobals === "function" ? cmd.optsWithGlobals() : cmd.opts();
  return {
    url: typeof rootOpts.url === "string" ? rootOpts.url : undefined,
    apiKey: typeof rootOpts.apiKey === "string" ? rootOpts.apiKey : undefined,
    json: Boolean(rootOpts.json),
  };
}

export function createClientFromCommand(cmd: Command): PipelineClient {
  const opts = getGlobalOptions(cmd);
  return new PipelineClient({
    baseUrl: opts.url,
    apiKey: opts.apiKey,
  });
}

export function isJsonOutput(cmd: Command): boolean {
  return Boolean(getGlobalOptions(cmd).json);
}

export function printJson(data: unknown): void {
  console.log(JSON.stringify(data, null, 2));
}

export function handleCliError(prefix: string, err: unknown): never {
  const message = err instanceof Error ? err.message : String(err);
  console.error(chalk.red(`${prefix}: ${message}`));
  process.exit(1);
}

export async function promptLine(question: string): Promise<string> {
  const readline = await import("node:readline");
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}
