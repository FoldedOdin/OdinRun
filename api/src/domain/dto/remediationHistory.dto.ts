export interface RemediationHistoryAttemptDTO {
  id: string;
  runId: string;
  stageName: string;
  ruleId: string;
  actionTaken: string;
  actionDetails: any;
  attemptNumber: number;
  outcome: "success" | "failure" | "pending";
  createdAt: Date;
  updatedAt: Date;
}

export interface RemediationHistoryDTO {
  runId: string;
  stageName: string;
  attempts: RemediationHistoryAttemptDTO[];
}
