import type { RemediationHistoryAttemptDTO } from "../../../../../domain/index.js";
import type { RemediationAttemptDocument } from "../../../../../models/RemediationHistory.js";

export class RemediationHistoryMapper {
  static toDTO(doc: RemediationAttemptDocument): RemediationHistoryAttemptDTO {
    return {
      id: doc._id.toString(),
      runId: doc.runId,
      stageName: doc.stageName,
      ruleId: doc.ruleId,
      actionTaken: doc.actionTaken,
      actionDetails: doc.actionDetails,
      attemptNumber: doc.attemptNumber,
      outcome: doc.outcome,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    };
  }
}
