import mongoose, { Schema } from "mongoose";

export type RemediationActionType = "retry" | "command" | "cleanup";

export interface RemediationRuleSchemaType {
  enabled: boolean;
  priority: number;
  name: string;
  match: {
    pipelineId: string | null;
    stageName: string | null;
    anyPatterns: string[];
    anyHintSubstrings: string[];
    stderrContains: string[];
    exitCodes: number[];
  };
  action: {
    type: RemediationActionType;
    maxAttempts: number;
    backoffSeconds: number;
    command?: string;
    cleanupCommand?: string;
  };
  auto: {
    enabled: boolean;
    minAttempts: number;
    disableBelowSuccessRate: number;
  };
  stats: {
    attempts: number;
    saves: number;
    failures: number;
    lastAppliedAt: Date | null;
    lastOutcomeAt: Date | null;
  };
  createdAt: Date;
  updatedAt: Date;
}

const remediationActionSchema = new Schema(
  {
    type: { type: String, required: true, enum: ["retry", "command", "cleanup"] },
    maxAttempts: { type: Number, required: true, min: 1, max: 5 },
    backoffSeconds: { type: Number, required: true, min: 0, max: 120 },
    command: { type: String, default: null },
    cleanupCommand: { type: String, default: null },
  },
  { _id: false },
);

const remediationMatchSchema = new Schema(
  {
    pipelineId: { type: String, default: null },
    stageName: { type: String, default: null },
    anyPatterns: { type: [String], default: [] },
    anyHintSubstrings: { type: [String], default: [] },
    stderrContains: { type: [String], default: [] },
    exitCodes: { type: [Number], default: [] },
  },
  { _id: false },
);

const remediationRuleSchema = new Schema(
  {
    enabled: { type: Boolean, default: true },
    priority: { type: Number, default: 100 },
    name: { type: String, required: true },
    match: { type: remediationMatchSchema, required: true },
    action: { type: remediationActionSchema, required: true },
    auto: {
      enabled: { type: Boolean, default: false },
      minAttempts: { type: Number, default: 10, min: 1, max: 500 },
      disableBelowSuccessRate: { type: Number, default: 0.2, min: 0, max: 1 },
    },
    stats: {
      attempts: { type: Number, default: 0, min: 0 },
      saves: { type: Number, default: 0, min: 0 },
      failures: { type: Number, default: 0, min: 0 },
      lastAppliedAt: { type: Date, default: null },
      lastOutcomeAt: { type: Date, default: null },
    },
  },
  { timestamps: { createdAt: "createdAt", updatedAt: "updatedAt" } },
);

remediationRuleSchema.index({ "match.pipelineId": 1, enabled: 1 });

export type RemediationRuleDocument = mongoose.HydratedDocument<RemediationRuleSchemaType>;

export const RemediationRule = mongoose.model<RemediationRuleSchemaType>(
  "RemediationRule",
  remediationRuleSchema,
);
