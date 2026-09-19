export interface RunnerRegistrationDTO {
  id: string;
  runnerId: string;
  name?: string;
  lastHeartbeatAt: Date;
  status: "online" | "offline";
  version?: string;
  hostname?: string;
  platform?: string;
  architecture?: string;
  labels: string[];
  capabilities: string[];
  activeRuns?: number;
  maxConcurrentRuns?: number;
  drainedAt?: Date;
  startedAt?: Date;
  metadata?: Record<string, unknown>;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface RegisterOrHeartbeatInput {
  runnerId: string;
  name?: string;
  lastHeartbeatAt: Date;
  status?: "online" | "offline";
  version?: string;
  hostname?: string;
  platform?: string;
  architecture?: string;
  labels?: string[];
  capabilities?: string[];
  activeRuns?: number;
  maxConcurrentRuns?: number;
  startedAt?: Date;
  metadata?: Record<string, unknown>;
}
