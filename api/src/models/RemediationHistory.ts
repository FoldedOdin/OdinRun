import mongoose, { Schema } from "mongoose";

export interface RemediationAttemptSchemaType {
  runId: string;
  stageName: string;
  ruleId: string;
  actionTaken: string;
  actionDetails: any;
  attemptNumber: number;
  outcome: "success" | "failure" | "pending";
  createdAt: Date;
  updatedAt: Date;
}

const remediationAttemptSchema = new Schema(
  {
    runId: { type: String, required: true },
    stageName: { type: String, required: true },
    ruleId: { type: String, required: true },
    actionTaken: { type: String, required: true },
    actionDetails: { type: Schema.Types.Mixed, default: {} },
    attemptNumber: { type: Number, required: true },
    outcome: { type: String, required: true, enum: ["success", "failure", "pending"] },
  },
  { timestamps: { createdAt: "createdAt", updatedAt: "updatedAt" } },
);

remediationAttemptSchema.index({ runId: 1, stageName: 1 });

export type RemediationAttemptDocument = mongoose.HydratedDocument<RemediationAttemptSchemaType>;

export const RemediationAttempt = mongoose.model<RemediationAttemptSchemaType>(
  "RemediationAttempt",
  remediationAttemptSchema,
);
