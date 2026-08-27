import type { Database } from "better-sqlite3";
import type { ISettingsRepository } from "../../../../domain/interfaces/database/ISettingsRepository.js";

export class SqliteSettingsRepository implements ISettingsRepository {
  constructor(private readonly db: Database) {}

  async get<T = unknown>(key: string): Promise<T | null> {
    const row = this.db.prepare("SELECT value FROM settings WHERE id = ?").get(key) as { value: string } | undefined;
    if (!row) {
      return null;
    }
    try {
      return JSON.parse(row.value) as T;
    } catch {
      return null;
    }
  }

  async set<T = unknown>(key: string, value: T): Promise<void> {
    const now = Date.now();
    const strValue = JSON.stringify(value);
    
    this.db.prepare(`
      INSERT INTO settings (id, value, created_at, updated_at)
      VALUES (@id, @value, @now, @now)
      ON CONFLICT(id) DO UPDATE SET
        value = excluded.value,
        updated_at = excluded.updated_at
    `).run({
      id: key,
      value: strValue,
      now
    });
  }

  async getAll(): Promise<Record<string, unknown>> {
    const rows = this.db.prepare("SELECT id, value FROM settings").all() as { id: string, value: string }[];
    const result: Record<string, unknown> = {};
    
    for (const row of rows) {
      try {
        result[row.id] = JSON.parse(row.value);
      } catch {
        // Skip invalid JSON
      }
    }
    
    return result;
  }
}
