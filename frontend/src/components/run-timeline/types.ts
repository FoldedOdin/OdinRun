export type StageStatus = "pending" | "running" | "success" | "failed" | "skipped";
export type RunStatus = "queued" | "running" | "success" | "failed" | "cancelled";

export interface TimelineStage {
  name: string;
  status: StageStatus;
  durationLabel: string;
  startedAt?: string | null;
  finishedAt?: string | null;
  durationMs?: number | null;
}

export interface StageMetrics {
  cpuSeconds: number | null;
  cpuPercentAvg: number | null;
  cpuPercentMax: number | null;
  memBytesMax: number | null;
  costUsdEstimated: number | null;
}

export interface StageView extends TimelineStage {
  image: string;
  logs: string;
  metrics: StageMetrics | null;
}

export interface RunView {
  id: string;
  pipelineId: string;
  branch: string;
  commitSha: string;
  triggeredBy: string;
  status: RunStatus;
  claimedBy?: string | null;
  stages: StageView[];
}
