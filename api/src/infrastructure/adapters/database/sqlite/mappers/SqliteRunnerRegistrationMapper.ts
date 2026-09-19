import type { RunnerRegistrationDTO } from "../../../../../domain/index.js";

export interface SqliteRunnerRegistrationRow {
  id: string;
  runner_id: string;
  name: string | null;
  last_heartbeat_at: string;
  status: string;
  version: string | null;
  hostname: string | null;
  platform: string | null;
  architecture: string | null;
  labels_json: string;
  capabilities_json: string;
  active_runs: number;
  max_concurrent_runs: number;
  drained_at: string | null;
  started_at: string | null;
  metadata_json: string;
  created_at: string;
  updated_at: string;
}

export class SqliteRunnerRegistrationMapper {
  static toDTO(row: SqliteRunnerRegistrationRow): RunnerRegistrationDTO {
    return {
      id: row.id,
      runnerId: row.runner_id,
      name: row.name ?? undefined,
      lastHeartbeatAt: row.last_heartbeat_at ? new Date(row.last_heartbeat_at) : new Date(),
      status: row.status as "online" | "offline",
      version: row.version ?? undefined,
      hostname: row.hostname ?? undefined,
      platform: row.platform ?? undefined,
      architecture: row.architecture ?? undefined,
      labels: row.labels_json ? JSON.parse(row.labels_json) : [],
      capabilities: row.capabilities_json ? JSON.parse(row.capabilities_json) : [],
      activeRuns: row.active_runs ?? 0,
      maxConcurrentRuns: row.max_concurrent_runs ?? 1,
      drainedAt: row.drained_at ? new Date(row.drained_at) : undefined,
      startedAt: row.started_at ? new Date(row.started_at) : undefined,
      metadata: row.metadata_json ? JSON.parse(row.metadata_json) : undefined,
      createdAt: row.created_at ? new Date(row.created_at) : undefined,
      updatedAt: row.updated_at ? new Date(row.updated_at) : undefined,
    };
  }

  static toRow(dto: RunnerRegistrationDTO): SqliteRunnerRegistrationRow {
    return {
      id: dto.id,
      runner_id: dto.runnerId,
      name: dto.name ?? null,
      last_heartbeat_at: dto.lastHeartbeatAt
        ? dto.lastHeartbeatAt.toISOString()
        : new Date().toISOString(),
      status: dto.status,
      version: dto.version ?? null,
      hostname: dto.hostname ?? null,
      platform: dto.platform ?? null,
      architecture: dto.architecture ?? null,
      labels_json: JSON.stringify(dto.labels ?? []),
      capabilities_json: JSON.stringify(dto.capabilities ?? []),
      active_runs: dto.activeRuns ?? 0,
      max_concurrent_runs: dto.maxConcurrentRuns ?? 1,
      drained_at: dto.drainedAt ? dto.drainedAt.toISOString() : null,
      started_at: dto.startedAt ? dto.startedAt.toISOString() : null,
      metadata_json: JSON.stringify(dto.metadata ?? {}),
      created_at: dto.createdAt ? dto.createdAt.toISOString() : new Date().toISOString(),
      updated_at: dto.updatedAt ? dto.updatedAt.toISOString() : new Date().toISOString(),
    };
  }
}
