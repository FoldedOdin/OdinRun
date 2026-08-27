export interface FailureContextEventDTO {
  type: string;
  timestamp: string;
  payload: any;
}

export interface FailureContextArtifactDTO {
  name: string;
  size: number;
  path: string;
}

export interface FailureContextDTO {
  runId: string;
  pipelineId: string | null;
  stageName: string;
  stageError?: string;
  exitCode?: number;
  tailLogs: string;
  recentEvents: FailureContextEventDTO[];
  artifacts: FailureContextArtifactDTO[];
  attemptCount: number;
  environment: Record<string, string>;
  runnerCapabilities?: string[];
}
