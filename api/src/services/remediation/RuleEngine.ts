import type { FailureContextDTO, RemediationRuleDTO } from "../../domain/index.js";

export interface MatchedRuleResult {
  matched: boolean;
  rule?: RemediationRuleDTO;
  reason?: string;
}

export class RuleEngine {
  /**
   * Evaluates all active rules against the given failure context and returns the first matching rule,
   * sorted by priority (lowest number = highest priority).
   */
  evaluate(context: FailureContextDTO, rules: RemediationRuleDTO[]): MatchedRuleResult {
    // Filter active rules and sort by priority ascending (1 is higher priority than 10)
    const activeRules = rules
      .filter((r) => r.enabled)
      .sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100));

    for (const rule of activeRules) {
      if (this.isMatch(context, rule)) {
        return { matched: true, rule, reason: `Matched rule: ${rule.name}` };
      }
    }

    return { matched: false, reason: "No active rules matched the failure context." };
  }

  private isMatch(context: FailureContextDTO, rule: RemediationRuleDTO): boolean {
    const { match } = rule;

    // 1. Pipeline ID match
    if (match.pipelineId && match.pipelineId !== context.pipelineId) {
      return false;
    }

    // 2. Stage Name match
    if (match.stageName && match.stageName !== context.stageName) {
      return false;
    }

    // 3. Exit Codes match
    if (match.exitCodes && match.exitCodes.length > 0) {
      if (context.exitCode === undefined || !match.exitCodes.includes(context.exitCode)) {
        return false;
      }
    }

    // 4. Stderr Contains match (basic substring search in tailLogs)
    if (match.stderrContains && match.stderrContains.length > 0) {
      const logsLower = (context.tailLogs || "").toLowerCase();
      const hasStderrMatch = match.stderrContains.some((substr) =>
        logsLower.includes(substr.toLowerCase()),
      );
      if (!hasStderrMatch) {
        return false;
      }
    }

    // 5. Any Patterns / Hint Substrings
    // If these exist, at least one must match if we consider them required conditions,
    // OR we can treat them as "if specified, it must match".
    // According to initial spec: "anyPatterns" means "if present, at least one must match"
    if (match.anyHintSubstrings && match.anyHintSubstrings.length > 0) {
      const errorStr = (context.stageError || "").toLowerCase();
      const hasHintMatch = match.anyHintSubstrings.some((hint) =>
        errorStr.includes(hint.toLowerCase()),
      );
      if (!hasHintMatch) {
        return false;
      }
    }

    // anyPatterns typically regex, we'll compile and test against tailLogs and stageError
    if (match.anyPatterns && match.anyPatterns.length > 0) {
      const textToSearch = `${context.stageError || ""} ${context.tailLogs || ""}`;
      const hasPatternMatch = match.anyPatterns.some((pattern) => {
        try {
          const regex = new RegExp(pattern, "i");
          return regex.test(textToSearch);
        } catch (_e) {
          return false; // ignore invalid regexes
        }
      });
      if (!hasPatternMatch) {
        return false;
      }
    }

    return true;
  }
}
