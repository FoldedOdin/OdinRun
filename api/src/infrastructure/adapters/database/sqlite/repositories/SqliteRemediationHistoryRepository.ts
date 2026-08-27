import type { Database } from "better-sqlite3";
import type { IRemediationHistoryRepository, RemediationHistoryAttemptDTO } from "../../../../../domain/index.js";
import { SqliteRemediationHistoryMapper, type SqliteRemediationAttemptRow } from "../mappers/index.js";

export class SqliteRemediationHistoryRepository implements IRemediationHistoryRepository {
  private readonly db: Database;

  constructor(db: Database) {
    this.db = db;
  }

  async findByRunAndStage(runId: string, stageName: string): Promise<RemediationHistoryAttemptDTO[]> {
    const rows = this.db
      .prepare(
        "SELECT * FROM remediation_attempts WHERE run_id = ? AND stage_name = ? ORDER BY created_at ASC",
      )
      .all(runId, stageName) as SqliteRemediationAttemptRow[];

    return rows.map((r) => SqliteRemediationHistoryMapper.toDTO(r));
  }

  async create(attempt: RemediationHistoryAttemptDTO): Promise<void> {
    const row = SqliteRemediationHistoryMapper.toRow(attempt);
    this.db
      .prepare(
        `
        INSERT INTO remediation_attempts (
          id, run_id, stage_name, rule_id, action_taken, action_details, attempt_number, outcome, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      )
      .run(
        row.id,
        row.run_id,
        row.stage_name,
        row.rule_id,
        row.action_taken,
        row.action_details,
        row.attempt_number,
        row.outcome,
        row.created_at,
        row.updated_at,
      );
  }
}
