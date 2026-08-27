import type { Diagnosis } from "../../domain/models/ai/Diagnosis.js";
import type { RecoveryActionDecision } from "../remediation/RecoveryActions.js";
import { SafetyPolicy } from "./SafetyPolicy.js";
import { CapabilityValidator } from "./CapabilityValidator.js";

export class RecoveryPlanner {
  static createPlan(diagnosis: Diagnosis, attemptNumber: number, runnerCapabilities: string[] = []): RecoveryActionDecision | null {
    // Determine the action. If commands are suggested and allowed, we do "command" or "cleanup".
    // If no commands, maybe just "retry" if confidence is high.
    
    let commandToRun: string | undefined = undefined;

    // We only take the first safe command for simplicity
    if (diagnosis.commands && diagnosis.commands.length > 0) {
      const suggestedCmd = diagnosis.commands[0] ?? "";
      if (suggestedCmd === "retry") {
        return {
          action: "retry",
          attemptNumber,
          maxAttempts: 3,
          backoffSeconds: 5,
          approved: false,
          humanApprovalMode: "suggested",
        };
      } else if (SafetyPolicy.isCommandAllowed(suggestedCmd)) {
        commandToRun = suggestedCmd;
      } else {
        // AI suggested a command but it was rejected by safety policy
        return null;
      }
    }

    if (commandToRun) {
      const decision: RecoveryActionDecision = {
        action: "command",
        attemptNumber,
        maxAttempts: 3,
        backoffSeconds: 5,
        command: commandToRun,
        approved: false,
        humanApprovalMode: "suggested",
      };
      
      if (!CapabilityValidator.isValid(decision, runnerCapabilities)) {
        return null;
      }
      
      return decision;
    }

    // No commands, can we just retry? 
    // If confidence is relatively high and they suggested actions but no commands, maybe we just retry.
    if (diagnosis.confidence > 70) {
      return {
        action: "retry",
        attemptNumber,
        maxAttempts: 3,
        backoffSeconds: 5,
        approved: false,
        humanApprovalMode: "suggested",
      };
    }

    return null; // No actionable plan
  }
}
