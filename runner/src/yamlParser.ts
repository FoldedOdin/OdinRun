/**
 * Parses and validates `.pipelineos.yml` contents against the Phase 1 schema.
 * Supports both PipelineOS native syntax and GitHub Actions format fallback.
 */
import { parse as parseYaml } from "yaml";
import type { PipelineDefinition, PipelineStage, PipelineTrigger } from "./types.js";

function requiredString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`invalid ${field}: expected non-empty string`);
  }
  return value;
}

function readStringArray(value: unknown, field: string, defaultValue?: string[]): string[] {
  if (value === undefined && defaultValue !== undefined) return defaultValue;
  if (typeof value === "string") return [value];
  if (!Array.isArray(value)) throw new Error(`invalid ${field}: expected array`);
  const items: string[] = [];
  for (const item of value) {
    if (typeof item !== "string" || item.trim() === "")
      throw new Error(`invalid ${field}: expected string values`);
    items.push(item);
  }
  return items;
}

function readOptionalStringArray(value: unknown, field: string): string[] {
  if (value === undefined || value === null) return [];
  return readStringArray(value, field);
}

function readOptionalEnv(value: unknown, field: string): Record<string, string> {
  if (value === undefined || value === null) return {};
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`invalid ${field}: expected mapping`);
  }
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (typeof v !== "string") throw new Error(`invalid ${field}.${k}: expected string`);
    env[k] = v;
  }
  return env;
}

function readOptionalInt(value: unknown, field: string): number | null {
  if (value === undefined || value === null) return null;
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    !Number.isInteger(value) ||
    value <= 0
  ) {
    throw new Error(`invalid ${field}: expected positive integer`);
  }
  return value;
}

function parseTriggers(value: unknown): PipelineTrigger[] {
  if (value === undefined || value === null) {
    return ["push", "pull_request"];
  }
  let keys: string[] = [];
  if (typeof value === "string") {
    keys = [value];
  } else if (Array.isArray(value)) {
    keys = value.filter((v): v is string => typeof v === "string");
  } else if (typeof value === "object") {
    keys = Object.keys(value);
  }
  const valid: PipelineTrigger[] = [];
  for (const k of keys) {
    if (k === "push" || k === "pull_request") {
      valid.push(k as PipelineTrigger);
    }
  }
  return valid.length > 0 ? valid : ["push", "pull_request"];
}

function parseSingleStage(s: unknown, idx: number): PipelineStage {
  if (typeof s !== "object" || s === null || Array.isArray(s)) {
    throw new Error(`invalid stages[${String(idx)}]: expected mapping`);
  }
  const stage = s as Record<string, unknown>;
  const stageName = requiredString(stage.name, `stages[${String(idx)}].name`);
  const image = requiredString(stage.image, `stages[${String(idx)}].image`);
  const run = requiredString(stage.run, `stages[${String(idx)}].run`);
  const depends_on = readOptionalStringArray(
    stage.depends_on,
    `stages[${String(idx)}].depends_on`,
  );
  const env = readOptionalEnv(stage.env, `stages[${String(idx)}].env`);
  const timeout_minutes = readOptionalInt(
    stage.timeout_minutes,
    `stages[${String(idx)}].timeout_minutes`,
  );

  const artifacts = readOptionalStringArray(stage.artifacts, `stages[${String(idx)}].artifacts`);

  let cache: { key: string; paths: string[] } | undefined = undefined;
  if (stage.cache !== undefined && stage.cache !== null) {
    if (typeof stage.cache !== "object" || Array.isArray(stage.cache)) {
      throw new Error(`invalid stages[${String(idx)}].cache: expected mapping`);
    }
    const c = stage.cache as Record<string, unknown>;
    const key = requiredString(c.key, `stages[${String(idx)}].cache.key`);
    const paths = readStringArray(c.paths, `stages[${String(idx)}].cache.paths`);
    cache = { key, paths };
  }

  return { name: stageName, image, run, depends_on, env, timeout_minutes, artifacts, cache };
}

function parseStages(root: Record<string, unknown>): PipelineStage[] {
  if (Array.isArray(root.stages)) {
    return root.stages.map((s, idx) => parseSingleStage(s, idx));
  }

  if (typeof root.jobs === "object" && root.jobs !== null && !Array.isArray(root.jobs)) {
    const stages: PipelineStage[] = [];
    const jobsObj = root.jobs as Record<string, unknown>;

    for (const [jobKey, jobVal] of Object.entries(jobsObj)) {
      if (typeof jobVal !== "object" || jobVal === null || Array.isArray(jobVal)) continue;
      const job = jobVal as Record<string, unknown>;

      const jobName = typeof job.name === "string" && job.name.trim() !== "" ? job.name : jobKey;
      const image =
        typeof job.image === "string" && job.image.trim() !== ""
          ? job.image
          : typeof job["runs-on"] === "string" && job["runs-on"].includes("node")
            ? "node:20-alpine"
            : "alpine:latest";

      let runCommands: string[] = [];
      if (Array.isArray(job.steps)) {
        for (const step of job.steps) {
          if (typeof step === "object" && step !== null && !Array.isArray(step)) {
            const stepObj = step as Record<string, unknown>;
            if (typeof stepObj.run === "string" && stepObj.run.trim() !== "") {
              runCommands.push(stepObj.run.trim());
            } else if (typeof stepObj.name === "string" && stepObj.name.trim() !== "") {
              runCommands.push(`echo "${stepObj.name.trim()}"`);
            }
          }
        }
      } else if (typeof job.run === "string") {
        runCommands.push(job.run);
      }

      const run =
        runCommands.length > 0 ? runCommands.join("\n") : `echo "Executing stage ${jobName}"`;

      let depends_on: string[] = [];
      if (Array.isArray(job.needs)) {
        depends_on = job.needs.filter((n): n is string => typeof n === "string");
      } else if (typeof job.needs === "string") {
        depends_on = [job.needs];
      } else if (Array.isArray(job.depends_on)) {
        depends_on = job.depends_on.filter((n): n is string => typeof n === "string");
      }

      const env = readOptionalEnv(job.env, `jobs.${jobKey}.env`);

      stages.push({
        name: jobName,
        image,
        run,
        depends_on,
        env,
        timeout_minutes: readOptionalInt(job.timeout_minutes, `jobs.${jobKey}.timeout_minutes`),
      });
    }

    if (stages.length > 0) return stages;
  }

  throw new Error("invalid stages: expected array under 'stages' or mapping under 'jobs'");
}

export function parsePipelineYaml(raw: string): PipelineDefinition {
  const doc: unknown = parseYaml(raw);
  if (typeof doc !== "object" || doc === null || Array.isArray(doc)) {
    throw new Error("invalid yaml: expected mapping at root");
  }

  const root = doc as Record<string, unknown>;
  const name = typeof root.name === "string" && root.name.trim() !== "" ? root.name : "Pipeline";
  const on = parseTriggers(root.on);
  const stages = parseStages(root);

  const nameSet = new Set<string>();
  for (const s of stages) {
    if (nameSet.has(s.name)) throw new Error(`invalid stages: duplicate stage name "${s.name}"`);
    nameSet.add(s.name);
  }
  for (const s of stages) {
    for (const dep of s.depends_on) {
      if (!nameSet.has(dep))
        throw new Error(`invalid stages: "${s.name}" depends_on missing stage "${dep}"`);
    }
  }

  return { name, on, stages };
}
