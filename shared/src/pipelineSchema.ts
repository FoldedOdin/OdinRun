import { s, SchemaValidationError, type ValidationIssue } from "./schema.js";

export type PipelineTrigger = "push" | "pull_request";

export interface StageCacheConfig {
  key: string;
  paths: string[];
  volume?: string;
  mountPath?: string;
}

export interface PipelineStage {
  name: string;
  image: string;
  run: string;
  depends_on: string[];
  env: Record<string, string>;
  timeout_minutes: number | null;
  artifacts?: string[];
  cache?: StageCacheConfig;
}

export interface PipelineDefinition {
  name: string;
  repository?: string;
  on: PipelineTrigger[];
  stages: PipelineStage[];
}

export interface YamlLinePos {
  line: number;
  col: number;
}

export interface YamlDocumentAdapter {
  contents: unknown;
  errors: Array<{ message: string; pos?: [number, number] }>;
  toJS(): unknown;
  getIn?(path: unknown[], keepScalar?: boolean): unknown;
}

export interface YamlLibraryLike {
  parseDocument(
    source: string,
    options?: { lineCounter?: unknown },
  ): YamlDocumentAdapter;
  LineCounter: new () => {
    linePos(offset: number): YamlLinePos;
  };
}

const EnvSchema = s.record(s.string());

const CacheSchema = s
  .object({
    key: s.string().nonempty().optional(),
    paths: s.union<string[]>([s.string().nonempty(), s.array(s.string().nonempty())]).optional(),
    volume: s.string().nonempty().optional(),
    path: s.string().nonempty().optional(),
    mountPath: s.string().nonempty().optional(),
  })
  .strict()
  .refine(
    (c) => Boolean((c.key && c.paths) || (c.volume && (c.path || c.mountPath || c.paths))),
    "cache must define either (key and paths) or (volume and path/mountPath)",
  );

const RawStageSchema = s
  .object({
    name: s.string().nonempty(),
    image: s.string().nonempty(),
    run: s.string().nonempty(),
    depends_on: s
      .union<string[] | string>([s.string().nonempty(), s.array(s.string().nonempty())])
      .optional(),
    env: EnvSchema.optional(),
    timeout_minutes: s.number().int().positive().nullable().optional(),
    artifacts: s
      .union<string[] | string>([s.string().nonempty(), s.array(s.string().nonempty())])
      .optional(),
    cache: CacheSchema.optional(),
  })
  .strict();

function toStringArray(val: string[] | string | undefined): string[] {
  if (val === undefined) return [];
  return Array.isArray(val) ? val : [val];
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
      valid.push(k);
    }
  }
  return valid.length > 0 ? valid : ["push", "pull_request"];
}

function normalizeCache(raw: ReturnType<typeof CacheSchema.parse>): StageCacheConfig {
  const paths = toStringArray(raw.paths);
  const mountPath = raw.mountPath ?? raw.path;
  const key = raw.key ?? raw.volume ?? "default";
  return {
    key,
    paths: paths.length > 0 ? paths : mountPath ? [mountPath] : [],
    ...(raw.volume ? { volume: raw.volume } : {}),
    ...(mountPath ? { mountPath } : {}),
  };
}

function validateStageGraph(stages: PipelineStage[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const nameToIndex = new Map<string, number>();

  for (let i = 0; i < stages.length; i += 1) {
    const stage = stages[i];
    if (nameToIndex.has(stage.name)) {
      issues.push({
        path: ["stages", String(i), "name"],
        message: `duplicate stage name "${stage.name}"`,
      });
    } else {
      nameToIndex.set(stage.name, i);
    }
  }

  for (let i = 0; i < stages.length; i += 1) {
    const stage = stages[i];
    for (let j = 0; j < stage.depends_on.length; j += 1) {
      const dep = stage.depends_on[j];
      if (!nameToIndex.has(dep)) {
        issues.push({
          path: ["stages", String(i), "depends_on", String(j)],
          message: `"${stage.name}" depends_on missing stage "${dep}"`,
        });
      }
    }
  }

  // Detect dependency cycles via DFS
  const state = new Map<string, "visiting" | "visited">();
  const byName = new Map(stages.map((st, idx) => [st.name, { st, idx }]));

  const visit = (name: string): boolean => {
    const stState = state.get(name);
    if (stState === "visiting") return true;
    if (stState === "visited") return false;
    state.set(name, "visiting");
    const entry = byName.get(name);
    if (entry) {
      for (const dep of entry.st.depends_on) {
        if (byName.has(dep) && visit(dep)) {
          issues.push({
            path: ["stages", String(entry.idx), "depends_on"],
            message: `circular dependency involving stage "${name}" -> "${dep}"`,
          });
          return false;
        }
      }
    }
    state.set(name, "visited");
    return false;
  };

  for (const stage of stages) {
    if (!state.has(stage.name)) {
      visit(stage.name);
    }
  }

  return issues;
}

function convertGithubJobs(jobsObj: Record<string, unknown>): PipelineStage[] {
  const stages: PipelineStage[] = [];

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

    const runCommands: string[] = [];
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

    const envRes = job.env !== undefined ? EnvSchema.safeParse(job.env) : { success: true as const, data: {} };
    if (!envRes.success) {
      throw new SchemaValidationError(
        envRes.error.issues.map((i) => ({ ...i, path: ["jobs", jobKey, "env", ...i.path] })),
      );
    }

    const timeoutRes =
      job.timeout_minutes !== undefined && job.timeout_minutes !== null
        ? s.number().int().positive().safeParse(job.timeout_minutes)
        : { success: true as const, data: null };
    if (!timeoutRes.success) {
      throw new SchemaValidationError(
        timeoutRes.error.issues.map((i) => ({
          ...i,
          path: ["jobs", jobKey, "timeout_minutes", ...i.path],
        })),
      );
    }

    stages.push({
      name: jobName,
      image,
      run,
      depends_on,
      env: envRes.data,
      timeout_minutes: timeoutRes.data,
    });
  }

  return stages;
}

export function validatePipelineObject(doc: unknown): PipelineDefinition {
  if (typeof doc !== "object" || doc === null || Array.isArray(doc)) {
    throw new SchemaValidationError([{ path: [], message: "expected mapping at root" }]);
  }

  const root = doc as Record<string, unknown>;
  const name = typeof root.name === "string" && root.name.trim() !== "" ? root.name : "Pipeline";
  const repository =
    typeof root.repository === "string" && root.repository.trim() !== ""
      ? root.repository.trim()
      : undefined;
  const on = parseTriggers(root.on);

  let stages: PipelineStage[];

  if (Array.isArray(root.stages)) {
    const parsedStages: PipelineStage[] = [];
    const allIssues: ValidationIssue[] = [];

    for (let i = 0; i < root.stages.length; i += 1) {
      const res = RawStageSchema.safeParse(root.stages[i]);
      if (!res.success) {
        for (const issue of res.error.issues) {
          allIssues.push({ ...issue, path: ["stages", String(i), ...issue.path] });
        }
        continue;
      }
      const st = res.data;
      parsedStages.push({
        name: st.name,
        image: st.image,
        run: st.run,
        depends_on: toStringArray(st.depends_on),
        env: st.env ?? {},
        timeout_minutes: st.timeout_minutes ?? null,
        artifacts: toStringArray(st.artifacts),
        ...(st.cache ? { cache: normalizeCache(st.cache) } : {}),
      });
    }

    if (allIssues.length > 0) {
      throw new SchemaValidationError(allIssues);
    }
    stages = parsedStages;
  } else if (typeof root.jobs === "object" && root.jobs !== null && !Array.isArray(root.jobs)) {
    stages = convertGithubJobs(root.jobs as Record<string, unknown>);
    if (stages.length === 0) {
      throw new SchemaValidationError([
        { path: ["jobs"], message: "expected at least one valid job under 'jobs'" },
      ]);
    }
  } else {
    throw new SchemaValidationError([
      {
        path: ["stages"],
        message: "expected array under 'stages' or mapping under 'jobs'",
      },
    ]);
  }

  const graphIssues = validateStageGraph(stages);
  if (graphIssues.length > 0) {
    throw new SchemaValidationError(graphIssues);
  }

  return {
    name,
    ...(repository ? { repository } : {}),
    on,
    stages,
  };
}

function resolveNodeLine(
  doc: YamlDocumentAdapter,
  lineCounter: { linePos(offset: number): YamlLinePos },
  issuePath: string[],
): YamlLinePos | undefined {
  if (!doc.getIn) return undefined;
  const typedPath = issuePath.map((seg) => (/^\d+$/.test(seg) ? Number(seg) : seg));
  for (let len = typedPath.length; len >= 0; len -= 1) {
    const sub = typedPath.slice(0, len);
    const node = doc.getIn(sub, true) as { range?: [number, number, number?] } | undefined;
    if (node && Array.isArray(node.range) && typeof node.range[0] === "number") {
      return lineCounter.linePos(node.range[0]);
    }
  }
  return undefined;
}

export function parseAndValidatePipelineYaml(
  raw: string,
  yamlLib: YamlLibraryLike,
): PipelineDefinition {
  const lineCounter = new yamlLib.LineCounter();
  const doc = yamlLib.parseDocument(raw, { lineCounter });

  if (doc.errors && doc.errors.length > 0) {
    const issues: ValidationIssue[] = doc.errors.map((err) => {
      const pos = err.pos ? lineCounter.linePos(err.pos[0]) : undefined;
      return {
        path: [],
        message: err.message,
        ...(pos ? { line: pos.line, column: pos.col } : {}),
      };
    });
    throw new SchemaValidationError(issues);
  }

  try {
    return validatePipelineObject(doc.toJS());
  } catch (err) {
    if (err instanceof SchemaValidationError) {
      const enrichedIssues = err.issues.map((issue) => {
        const pos = resolveNodeLine(doc, lineCounter, issue.path);
        return pos ? { ...issue, line: pos.line, column: pos.col } : issue;
      });
      throw new SchemaValidationError(enrichedIssues);
    }
    throw err;
  }
}
