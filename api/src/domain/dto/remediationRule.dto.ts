export type RemediationActionType = "retry" | "command" | "cleanup";

export interface RemediationRuleMatchDTO {
  pipelineId: string | null;
  stageName: string | null;
  anyPatterns: string[];
  anyHintSubstrings: string[];
  stderrContains: string[];
  exitCodes: number[];
}

export type RemediationRuleActionDTO =
  | {
      type: "retry";
      maxAttempts: number;
      backoffSeconds: number;
    }
  | {
      type: "command";
      command: string;
      maxAttempts: number;
      backoffSeconds: number;
    }
  | {
      type: "cleanup";
      cleanupCommand: string;
      maxAttempts: number;
      backoffSeconds: number;
    };

export interface RemediationRuleAutoDTO {
  enabled: boolean;
  minAttempts: number;
  disableBelowSuccessRate: number;
}

export interface RemediationRuleStatsDTO {
  attempts: number;
  saves: number;
  failures: number;
  lastAppliedAt: Date | null;
  lastOutcomeAt: Date | null;
}

export interface RemediationRuleDTO {
  id: string;
  enabled: boolean;
  priority: number;
  name: string;
  match: RemediationRuleMatchDTO;
  action: RemediationRuleActionDTO;
  auto: RemediationRuleAutoDTO;
  stats: RemediationRuleStatsDTO;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateRemediationRuleInput {
  enabled?: boolean;
  priority?: number;
  name: string;
  match: RemediationRuleMatchDTO;
  action: RemediationRuleActionDTO;
  auto?: RemediationRuleAutoDTO;
  stats?: Partial<RemediationRuleStatsDTO>;
}

export interface UpdateRemediationRuleInput {
  enabled?: boolean;
  priority?: number;
  name?: string;
  match?: Partial<RemediationRuleMatchDTO>;
  action?: Partial<RemediationRuleActionDTO>;
  auto?: Partial<RemediationRuleAutoDTO>;
  stats?: Partial<RemediationRuleStatsDTO>;
}
