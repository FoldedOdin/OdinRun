import type { RemediationHistoryAttemptDTO } from "../../dto/index.js";

export interface IRemediationHistoryRepository {
  findByRunAndStage(runId: string, stageName: string): Promise<RemediationHistoryAttemptDTO[]>;
  create(attempt: RemediationHistoryAttemptDTO): Promise<void>;
}
