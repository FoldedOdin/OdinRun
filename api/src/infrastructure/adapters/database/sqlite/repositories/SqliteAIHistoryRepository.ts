import type { Database } from "better-sqlite3";
import type { IAIHistoryRepository } from "../../../../../domain/interfaces/database/IAIHistoryRepository.js";
import type { AIHistoryRecordDTO } from "../../../../../domain/dto/index.js";

export class SqliteAIHistoryRepository implements IAIHistoryRepository {
  constructor(private readonly db: Database) {}

  async findById(id: string): Promise<AIHistoryRecordDTO | null> {
    const row = this.db.prepare("SELECT * FROM ai_history WHERE id = ?").get(id);
    if (!row) return null;
    return this.mapRow(row);
  }

  async findByRunAndStage(runId: string, stageName: string): Promise<AIHistoryRecordDTO[]> {
    const rows = this.db.prepare(
      "SELECT * FROM ai_history WHERE run_id = ? AND stage_name = ? ORDER BY created_at DESC"
    ).all(runId, stageName);
    return rows.map((r) => this.mapRow(r));
  }

  async create(record: AIHistoryRecordDTO): Promise<void> {
    this.db.prepare(
      `INSERT INTO ai_history (
        id, run_id, stage_name, failure_context, diagnosis, recovery_decision, 
        is_executed, is_successful, failure_fingerprint, provider, model, 
        temperature, prompt_version, latency_ms, token_count, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      record.id,
      record.runId,
      record.stageName,
      JSON.stringify(record.failureContext),
      JSON.stringify(record.diagnosis),
      JSON.stringify(record.recoveryDecision),
      record.isExecuted ? 1 : 0,
      record.isSuccessful === undefined ? null : record.isSuccessful ? 1 : 0,
      record.failureFingerprint ?? null,
      record.provider ?? null,
      record.model ?? null,
      record.temperature ?? null,
      record.promptVersion ?? null,
      record.latencyMs ?? null,
      record.tokenCount ?? null,
      record.createdAt,
      record.updatedAt
    );
  }

  async findByPipelineAndStage(pipelineId: string, stageName: string): Promise<AIHistoryRecordDTO[]> {
    const stmt = this.db.prepare(`
      SELECT * FROM ai_history
      WHERE stage_name = ? AND json_extract(failure_context, '$.pipelineId') = ?
      ORDER BY created_at DESC
    `);
    const rows = stmt.all(stageName, pipelineId) as any[];
    return rows.map((r) => this.mapRow(r));
  }

  async findByFingerprint(pipelineId: string, fingerprint: string): Promise<AIHistoryRecordDTO[]> {
    const stmt = this.db.prepare(`
      SELECT * FROM ai_history
      WHERE failure_fingerprint = ? AND json_extract(failure_context, '$.pipelineId') = ?
      ORDER BY created_at DESC
    `);
    const rows = stmt.all(fingerprint, pipelineId) as any[];
    return rows.map((r) => this.mapRow(r));
  }

  async findRecent(limit: number, offset: number, pipelineId?: string): Promise<AIHistoryRecordDTO[]> {
    let query = `SELECT * FROM ai_history`;
    const params: any[] = [];
    if (pipelineId) {
      query += ` WHERE json_extract(failure_context, '$.pipelineId') = ?`;
      params.push(pipelineId);
    }
    query += ` ORDER BY created_at DESC LIMIT ? OFFSET ?`;
    params.push(limit, offset);
    
    const rows = this.db.prepare(query).all(...params) as any[];
    return rows.map((r) => this.mapRow(r));
  }

  async updateExecutionStatus(
    id: string,
    isExecuted: boolean,
    isSuccessful?: boolean,
  ): Promise<boolean> {
    const now = Date.now();
    const result = this.db.prepare(
      `UPDATE ai_history 
       SET is_executed = ?, is_successful = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      isExecuted ? 1 : 0,
      isSuccessful === undefined ? null : isSuccessful ? 1 : 0,
      now,
      id
    );
    return result.changes > 0;
  }

  private mapRow(row: any): AIHistoryRecordDTO {
    return {
      id: row.id,
      runId: row.run_id,
      stageName: row.stage_name,
      failureContext: JSON.parse(row.failure_context),
      diagnosis: JSON.parse(row.diagnosis),
      recoveryDecision: JSON.parse(row.recovery_decision),
      isExecuted: Boolean(row.is_executed),
      isSuccessful: row.is_successful === null ? undefined : Boolean(row.is_successful),
      failureFingerprint: row.failure_fingerprint ?? undefined,
      provider: row.provider ?? undefined,
      model: row.model ?? undefined,
      temperature: row.temperature ?? undefined,
      promptVersion: row.prompt_version ?? undefined,
      latencyMs: row.latency_ms ?? undefined,
      tokenCount: row.token_count ?? undefined,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}
