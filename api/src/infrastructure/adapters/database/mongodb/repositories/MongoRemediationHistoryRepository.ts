import type {
  IRemediationHistoryRepository,
  RemediationHistoryAttemptDTO,
} from "../../../../../domain/index.js";
import { RemediationAttempt } from "../../../../../models/RemediationHistory.js";
import { RemediationHistoryMapper } from "../mappers/RemediationHistoryMapper.js";

export class MongoRemediationHistoryRepository implements IRemediationHistoryRepository {
  async findByRunAndStage(runId: string, stageName: string): Promise<RemediationHistoryAttemptDTO[]> {
    const docs = await RemediationAttempt.find({ runId, stageName }).sort({ createdAt: 1 }).exec();
    return docs.map(doc => RemediationHistoryMapper.toDTO(doc));
  }

  async create(attempt: RemediationHistoryAttemptDTO): Promise<void> {
    const doc = new RemediationAttempt({
      _id: attempt.id,
      runId: attempt.runId,
      stageName: attempt.stageName,
      ruleId: attempt.ruleId,
      actionTaken: attempt.actionTaken,
      actionDetails: attempt.actionDetails,
      attemptNumber: attempt.attemptNumber,
      outcome: attempt.outcome,
      createdAt: attempt.createdAt,
      updatedAt: attempt.updatedAt,
    });
    await doc.save();
  }
}
