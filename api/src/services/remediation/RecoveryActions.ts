import type { RemediationRuleDTO } from "../../domain/index.js";

export interface RecoveryActionDecision {
  action: "retry" | "command" | "cleanup" | "abort";
  attemptNumber: number;
  maxAttempts: number;
  backoffSeconds: number;
  command?: string;
  cleanupCommand?: string;
  approved?: boolean;
  humanApprovalMode?: "manual" | "suggested" | "automatic";
}

export class RecoveryActionFactory {
  static create(
    rule: RemediationRuleDTO,
    attemptNumber: number,
  ): RecoveryActionDecision {
    const isExhausted = attemptNumber >= rule.action.maxAttempts;
    
    if (isExhausted) {
      return {
        action: "abort",
        attemptNumber,
        maxAttempts: rule.action.maxAttempts,
        backoffSeconds: 0,
      };
    }

    return {
      action: rule.action.type,
      attemptNumber,
      maxAttempts: rule.action.maxAttempts,
      backoffSeconds: rule.action.backoffSeconds,
      ...(rule.action.type === "command" && (rule.action as any).command
        ? { command: (rule.action as any).command }
        : {}),
      ...(rule.action.type === "cleanup" && (rule.action as any).cleanupCommand
        ? { cleanupCommand: (rule.action as any).cleanupCommand }
        : {}),
    };
  }
}
