export interface AIContext {
  runId: string;
  pipelineId: string;
  stageName: string;
  exitCode?: number;
  stageError?: string;
  tailLogs: string;
  attemptCount: number;
  runnerCapabilities?: string[];
  artifacts: { name: string; size: number }[];
  historicalFixes?: { command: string; confidenceScore: number; successRate: number; attempts: number }[];
}
