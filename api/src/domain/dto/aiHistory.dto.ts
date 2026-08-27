import type { Diagnosis } from "../models/ai/Diagnosis.js";
import type { RecoveryActionDecision } from "../../services/remediation/RecoveryActions.js";
import type { FailureContextDTO } from "./failureContext.dto.js";

export interface AIHistoryRecordDTO {
  id: string;
  runId: string;
  stageName: string;
  
  // The input context
  failureContext: FailureContextDTO;
  
  // The raw output from the AI Provider
  diagnosis: Diagnosis;
  
  // The validated output from RecoveryPlanner
  recoveryDecision: RecoveryActionDecision | null;
  
  // Lifecycle flags
  isExecuted: boolean;
  isSuccessful?: boolean;
  
  // Fingerprint and Telemetry
  failureFingerprint?: string;
  provider?: string;
  model?: string;
  temperature?: number;
  promptVersion?: string;
  latencyMs?: number;
  tokenCount?: number;
  
  createdAt: number;
  updatedAt: number;
}
