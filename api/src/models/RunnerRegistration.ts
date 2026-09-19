import mongoose, { Schema, Document } from "mongoose";

export interface IRunnerRegistration extends Document {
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
}

const RunnerRegistrationSchema = new Schema(
  {
    runnerId: { type: String, required: true, unique: true },
    name: { type: String },
    lastHeartbeatAt: { type: Date, required: true },
    status: { type: String, required: true, enum: ["online", "offline"], default: "online" },
    version: { type: String },
    hostname: { type: String },
    platform: { type: String },
    architecture: { type: String },
    labels: { type: [String], default: [] },
    capabilities: { type: [String], default: [] },
    activeRuns: { type: Number },
    maxConcurrentRuns: { type: Number },
    drainedAt: { type: Date },
    startedAt: { type: Date },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true },
);

export const RunnerRegistration = mongoose.model<IRunnerRegistration>(
  "RunnerRegistration",
  RunnerRegistrationSchema,
);
