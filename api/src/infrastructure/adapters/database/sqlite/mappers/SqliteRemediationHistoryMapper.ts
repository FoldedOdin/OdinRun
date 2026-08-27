import type { RemediationHistoryAttemptDTO } from "../../../../../domain/index.js";

export interface SqliteRemediationAttemptRow {
  id: string;
  run_id: string;
  stage_name: string;
  rule_id: string;
  action_taken: string;
  action_details: string;
  attempt_number: number;
  outcome: "success" | "failure" | "pending";
  created_at: string;
  updated_at: string;
}

export class SqliteRemediationHistoryMapper {
  static toDTO(row: SqliteRemediationAttemptRow): RemediationHistoryAttemptDTO {
    return {
      id: row.id,
      runId: row.run_id,
      stageName: row.stage_name,
      ruleId: row.rule_id,
      actionTaken: row.action_taken,
      actionDetails: JSON.parse(row.action_details || "{}"),
      attemptNumber: row.attempt_number,
      outcome: row.outcome,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    };
  }

  static toRow(dto: RemediationHistoryAttemptDTO): SqliteRemediationAttemptRow {
    return {
      id: dto.id,
      run_id: dto.runId,
      stage_name: dto.stageName,
      rule_id: dto.ruleId,
      action_taken: dto.actionTaken,
      action_details: JSON.stringify(dto.actionDetails),
      attempt_number: dto.attemptNumber,
      outcome: dto.outcome,
      created_at: dto.createdAt.toISOString(),
      updated_at: dto.updatedAt.toISOString(),
    };
  }
}
