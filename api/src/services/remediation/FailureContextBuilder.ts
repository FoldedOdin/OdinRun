import type {
  FailureContextDTO,
  FailureContextEventDTO,
  FailureContextArtifactDTO,
} from "../../domain/index.js";
import type { IPersistenceAdapter } from "../../domain/interfaces/database/IPersistenceAdapter.js";
import type { ILogStorageAdapter } from "../../domain/interfaces/storage/ILogStorageAdapter.js";
import { preprocessLogsForDiagnosis } from "../ai/LogPreprocessor.js";

export class FailureContextBuilder {
  constructor(
    private readonly db: IPersistenceAdapter,
    private readonly logStorage: ILogStorageAdapter,
  ) {}

  async build(
    runId: string,
    stageName: string,
    stageError?: string,
    exitCode?: number,
  ): Promise<FailureContextDTO> {
    const run = await this.db.runRepository.findById(runId);
    if (!run) {
      throw new Error(`Run ${runId} not found`);
    }

    const stage = await this.db.stageRepository.findStage(runId, stageName);
    if (!stage) {
      throw new Error(`Stage ${stageName} not found in run ${runId}`);
    }

    // 1. Fetch Tail Logs (last N lines of stderr/stdout from log storage)
    // For now we assume storage adapter has a getLogs or similar, or we just fetch the stream and tail it.
    // In PIP-34 we defined log storage, let's assume we can fetch the last 1000 lines.
    let tailLogs = "";
    try {
      const logStream = await this.logStorage.getLogsStream(run.pipelineId || "unknown", runId, stageName);
      // Read stream into string (we would tail in a real scenario to prevent OOM)
      let logData = "";
      for await (const chunk of logStream) {
        logData += chunk;
      }
      const preprocessed = preprocessLogsForDiagnosis(logData, {
        tailLines: 150,
        maxChars: 10_000,
        stageName,
        exitCode: exitCode ?? stage.exitCode ?? undefined,
      });
      tailLogs = preprocessed.processedLogs;
    } catch (err: any) {
      // If logs aren't available yet or failed
      tailLogs = `Failed to retrieve logs: ${err.message}`;
    }

    // 2. Fetch recent events (from Stage details or event store)
    // We'll approximate this by taking stage status
    const recentEvents: FailureContextEventDTO[] = [
      {
        type: "StageFailed",
        timestamp: new Date().toISOString(),
        payload: { error: stageError, exitCode },
      },
    ];

    // 3. Check artifacts
    const dbArtifacts = await this.db.artifactRepository.findByRunId(runId);
    const stageArtifacts = dbArtifacts.filter(a => a.stageName === stageName);
    const artifacts: FailureContextArtifactDTO[] = stageArtifacts.map((a: any) => ({
      name: a.name,
      size: a.size,
      path: a.path,
    }));

    // 4. Calculate attempts so far
    const history = await this.db.remediationHistoryRepository.findByRunAndStage(
      runId,
      stageName,
    );
    const attemptCount = history.length;

    return {
      runId,
      stageName,
      pipelineId: run.pipelineId,
      stageError,
      exitCode,
      tailLogs,
      recentEvents,
      artifacts,
      attemptCount,
      environment: {}, // Could be enriched later
    };
  }
}
