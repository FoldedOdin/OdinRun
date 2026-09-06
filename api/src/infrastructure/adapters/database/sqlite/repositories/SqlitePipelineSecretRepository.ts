import type { Database } from "better-sqlite3";
import type { IPipelineSecretRepository, PipelineSecretDTO } from "../../../../../domain/index.js";

export class SqlitePipelineSecretRepository implements IPipelineSecretRepository {
  constructor(private readonly db: Database) {}

  async getSecrets(pipelineId: string): Promise<PipelineSecretDTO[]> {
    const rows = this.db
      .prepare("SELECT pipeline_id, key, value, created_at FROM pipeline_secrets WHERE pipeline_id = ?")
      .all(pipelineId) as any[];
    
    return rows.map(r => ({
      pipelineId: r.pipeline_id,
      key: r.key,
      value: r.value,
      createdAt: r.created_at
    }));
  }

  async getSecret(pipelineId: string, key: string): Promise<PipelineSecretDTO | null> {
    const row = this.db
      .prepare("SELECT pipeline_id, key, value, created_at FROM pipeline_secrets WHERE pipeline_id = ? AND key = ?")
      .get(pipelineId, key) as any;
      
    if (!row) return null;
    return {
      pipelineId: row.pipeline_id,
      key: row.key,
      value: row.value,
      createdAt: row.created_at
    };
  }

  async setSecret(pipelineId: string, key: string, value: string): Promise<void> {
    this.db
      .prepare(`
        INSERT INTO pipeline_secrets (pipeline_id, key, value, created_at)
        VALUES (?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(pipeline_id, key) DO UPDATE SET value = excluded.value
      `)
      .run(pipelineId, key, value);
  }

  async deleteSecret(pipelineId: string, key: string): Promise<boolean> {
    const info = this.db
      .prepare("DELETE FROM pipeline_secrets WHERE pipeline_id = ? AND key = ?")
      .run(pipelineId, key);
    return info.changes > 0;
  }
}
