import type { Database } from "better-sqlite3";
import type {
  IRunnerRegistrationRepository,
  RunnerRegistrationDTO,
  RegisterOrHeartbeatInput,
} from "../../../../../domain/index.js";
import {
  SqliteRunnerRegistrationMapper,
  type SqliteRunnerRegistrationRow,
} from "../mappers/index.js";

export class SqliteRunnerRegistrationRepository implements IRunnerRegistrationRepository {
  private readonly db: Database;

  constructor(db: Database) {
    this.db = db;
  }

  async findByRunnerId(runnerId: string): Promise<RunnerRegistrationDTO | null> {
    const row = this.db
      .prepare("SELECT * FROM runner_registrations WHERE runner_id = ?")
      .get(runnerId) as SqliteRunnerRegistrationRow | undefined;
    return row ? SqliteRunnerRegistrationMapper.toDTO(row) : null;
  }

  async findAll(): Promise<RunnerRegistrationDTO[]> {
    const rows = this.db
      .prepare("SELECT * FROM runner_registrations ORDER BY updated_at DESC")
      .all() as SqliteRunnerRegistrationRow[];
    return rows.map((r) => SqliteRunnerRegistrationMapper.toDTO(r));
  }

  async registerOrHeartbeat(input: RegisterOrHeartbeatInput): Promise<RunnerRegistrationDTO> {
    const id = `runner_reg_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const nowStr = new Date().toISOString();
    const heartbeatStr =
      input.lastHeartbeatAt instanceof Date
        ? input.lastHeartbeatAt.toISOString()
        : String(input.lastHeartbeatAt);
    const status = input.status ?? "online";

    this.db
      .prepare(
        `
        INSERT INTO runner_registrations (
          id, runner_id, name, last_heartbeat_at, status, version, hostname, platform, architecture, labels_json, capabilities_json, active_runs, max_concurrent_runs, started_at, metadata_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(runner_id) DO UPDATE SET
          name = COALESCE(excluded.name, runner_registrations.name),
          last_heartbeat_at = excluded.last_heartbeat_at,
          status = excluded.status,
          version = COALESCE(excluded.version, runner_registrations.version),
          hostname = COALESCE(excluded.hostname, runner_registrations.hostname),
          platform = COALESCE(excluded.platform, runner_registrations.platform),
          architecture = COALESCE(excluded.architecture, runner_registrations.architecture),
          labels_json = COALESCE(excluded.labels_json, runner_registrations.labels_json),
          capabilities_json = COALESCE(excluded.capabilities_json, runner_registrations.capabilities_json),
          active_runs = COALESCE(excluded.active_runs, runner_registrations.active_runs),
          max_concurrent_runs = COALESCE(excluded.max_concurrent_runs, runner_registrations.max_concurrent_runs),
          started_at = COALESCE(excluded.started_at, runner_registrations.started_at),
          metadata_json = COALESCE(excluded.metadata_json, runner_registrations.metadata_json),
          updated_at = excluded.updated_at
      `,
      )
      .run(
        id,
        input.runnerId,
        input.name ?? null,
        heartbeatStr,
        status,
        input.version ?? null,
        input.hostname ?? null,
        input.platform ?? null,
        input.architecture ?? null,
        input.labels ? JSON.stringify(input.labels) : '[]',
        input.capabilities ? JSON.stringify(input.capabilities) : '[]',
        input.activeRuns ?? 0,
        input.maxConcurrentRuns ?? 1,
        input.startedAt ? (input.startedAt instanceof Date ? input.startedAt.toISOString() : String(input.startedAt)) : null,
        input.metadata ? JSON.stringify(input.metadata) : '{}',
        nowStr,
        nowStr,
      );

    const updated = await this.findByRunnerId(input.runnerId);
    if (!updated) {
      throw new Error("Failed to retrieve updated runner registration");
    }
    return updated;
  }

  async delete(runnerId: string): Promise<boolean> {
    const res = this.db
      .prepare("DELETE FROM runner_registrations WHERE runner_id = ?")
      .run(runnerId);
    return res.changes > 0;
  }

  async deleteAll(): Promise<void> {
    this.db.prepare("DELETE FROM runner_registrations").run();
  }
}
