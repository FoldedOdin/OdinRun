import fs from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Command } from "commander";
import { style as chalk } from "../style.js";
import {
  createClientFromCommand,
  handleCliError,
  isJsonOutput,
  printJson,
  promptLine,
} from "../context.js";
import { colorStatus, formatBytes } from "../formatters.js";

export interface ParsedPrometheusSample {
  name: string;
  labels: Record<string, string>;
  value: number;
}

export interface ParsedPrometheusMetric {
  name: string;
  type: string;
  help: string;
  samples: ParsedPrometheusSample[];
}

function parsePrometheusLabels(raw: string): Record<string, string> {
  const labels: Record<string, string> = {};
  const regex = /([a-zA-Z_][a-zA-Z0-9_]*)="((?:\\.|[^"\\])*)"/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(raw)) !== null) {
    const key = match[1];
    const val = match[2].replace(/\\n/g, "\n").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
    labels[key] = val;
  }
  return labels;
}

export function parsePrometheusText(text: string): ParsedPrometheusMetric[] {
  const byName = new Map<string, ParsedPrometheusMetric>();
  const sampleToParent = new Map<string, string>();
  const helpMap = new Map<string, string>();
  const typeMap = new Map<string, string>();

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith("# HELP ")) {
      const rest = line.slice("# HELP ".length);
      const spaceIdx = rest.indexOf(" ");
      if (spaceIdx > 0) {
        helpMap.set(rest.slice(0, spaceIdx), rest.slice(spaceIdx + 1));
      }
      continue;
    }

    if (line.startsWith("# TYPE ")) {
      const rest = line.slice("# TYPE ".length);
      const spaceIdx = rest.indexOf(" ");
      if (spaceIdx > 0) {
        const name = rest.slice(0, spaceIdx);
        const type = rest.slice(spaceIdx + 1).trim();
        typeMap.set(name, type);
        if (!byName.has(name)) {
          byName.set(name, {
            name,
            type,
            help: helpMap.get(name) ?? "",
            samples: [],
          });
        }
        if (type === "histogram") {
          sampleToParent.set(`${name}_bucket`, name);
          sampleToParent.set(`${name}_sum`, name);
          sampleToParent.set(`${name}_count`, name);
        }
      }
      continue;
    }

    if (line.startsWith("#")) continue;

    const match = /^([a-zA-Z_:][a-zA-Z0-9_:]*)(?:\{([^}]*)\})?\s+([^\s]+)$/.exec(line);
    if (!match) continue;

    const sampleName = match[1];
    const labelsStr = match[2] ?? "";
    const value = Number(match[3]);
    if (!Number.isFinite(value)) continue;

    const parentName = sampleToParent.get(sampleName) ?? sampleName;
    let metric = byName.get(parentName);
    if (!metric) {
      metric = {
        name: parentName,
        type: typeMap.get(parentName) ?? "untyped",
        help: helpMap.get(parentName) ?? "",
        samples: [],
      };
      byName.set(parentName, metric);
    }

    metric.samples.push({
      name: sampleName,
      labels: labelsStr ? parsePrometheusLabels(labelsStr) : {},
      value,
    });
  }

  return Array.from(byName.values());
}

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

  program
    .command("metrics")
    .description("Fetch and display Prometheus observability metrics (/metrics)")
    .option("--raw", "Print raw Prometheus exposition text", false)
    .option("--filter <pattern>", "Filter metrics by name substring")
    .action(async (options, cmd) => {
      const client = createClientFromCommand(cmd);
      try {
        const rawText = await client.getMetrics();
        const filterStr =
          typeof options.filter === "string" && options.filter.trim() !== ""
            ? options.filter.trim().toLowerCase()
            : null;

        if (options.raw && !filterStr && !isJsonOutput(cmd)) {
          process.stdout.write(rawText.endsWith("\n") ? rawText : `${rawText}\n`);
          return;
        }

        const parsed = parsePrometheusText(rawText);
        const filtered = filterStr
          ? parsed.filter((m) => m.name.toLowerCase().includes(filterStr))
          : parsed;

        if (isJsonOutput(cmd)) {
          printJson({ metrics: filtered });
          return;
        }

        if (options.raw) {
          for (const metric of filtered) {
            if (metric.help) console.log(`# HELP ${metric.name} ${metric.help}`);
            console.log(`# TYPE ${metric.name} ${metric.type}`);
            for (const s of metric.samples) {
              const labelPairs = Object.entries(s.labels)
                .map(([k, v]) => `${k}="${v}"`)
                .join(",");
              console.log(`${s.name}${labelPairs ? `{${labelPairs}}` : ""} ${s.value}`);
            }
          }
          return;
        }

        console.log(chalk.bold.cyan("\nOdinRun Prometheus Metrics\n"));
        if (filtered.length === 0) {
          console.log(chalk.yellow("No metrics matched."));
          return;
        }

        for (const metric of filtered) {
          const activeSamples = metric.samples;
          if (activeSamples.length === 0) continue;

          console.log(chalk.bold(metric.name) + chalk.gray(` (${metric.type})`));
          if (metric.help) {
            console.log(chalk.gray(`  ${metric.help}`));
          }

          if (metric.type === "histogram") {
            const sums = activeSamples.filter((s) => s.name === `${metric.name}_sum`);
            const counts = activeSamples.filter((s) => s.name === `${metric.name}_count`);
            for (let i = 0; i < counts.length; i += 1) {
              const countSample = counts[i];
              const sumSample = sums[i];
              const labelStr = formatSampleLabels(countSample.labels);
              const avg =
                countSample.value > 0 && sumSample
                  ? ` (avg ${(sumSample.value / countSample.value).toFixed(3)})`
                  : "";
              console.log(
                `  ${labelStr ? `${labelStr} ` : ""}count=${countSample.value}, sum=${sumSample?.value ?? 0}${avg}`,
              );
            }
          } else {
            for (const s of activeSamples) {
              const labelStr = formatSampleLabels(s.labels);
              const displayVal = metric.name.endsWith("_bytes")
                ? `${s.value} (${formatBytes(s.value)})`
                : String(s.value);
              console.log(`  ${labelStr ? `${labelStr}: ` : ""}${chalk.green(displayVal)}`);
            }
          }
          console.log("");
        }
      } catch (err) {
        handleCliError("Failed to fetch metrics", err);
      }
    });
}

function formatSampleLabels(labels: Record<string, string>): string {
  const entries = Object.entries(labels);
  if (entries.length === 0) return "";
  return chalk.cyan(`{${entries.map(([k, v]) => `${k}=${v}`).join(", ")}}`);
}
