import { describe, it, expect } from "vitest";
import { RuleEngine } from "./RuleEngine.js";
import type { FailureContextDTO, RemediationRuleDTO, RemediationRuleMatchDTO } from "../../domain/index.js";

describe("RuleEngine", () => {
  const engine = new RuleEngine();

  const mockContext = (overrides: Partial<FailureContextDTO> = {}): FailureContextDTO => ({
    runId: "test-run",
    pipelineId: "test-pipeline",
    stageName: "build",
    tailLogs: "compilation failed with ERESOLVE unable to resolve dependency tree",
    stageError: "Command failed with exit code 1",
    exitCode: 1,
    attemptCount: 0,
    recentEvents: [],
    artifacts: [],
    environment: {},
    runnerCapabilities: [],
    ...overrides,
  });

  const mockRule = (overrides: Partial<RemediationRuleDTO> = {}): RemediationRuleDTO => ({
    id: "rule_1",
    enabled: true,
    priority: 100,
    name: "Test Rule",
    match: {
      pipelineId: null,
      stageName: null,
      anyPatterns: [],
      anyHintSubstrings: [],
      stderrContains: [],
      exitCodes: [],
      ...(overrides.match || {})
    },
    action: {
      type: "retry",
      maxAttempts: 3,
      backoffSeconds: 0,
    },
    auto: {
      enabled: false,
      minAttempts: 10,
      disableBelowSuccessRate: 0.5,
    },
    stats: {
      attempts: 0,
      saves: 0,
      failures: 0,
      lastAppliedAt: null,
      lastOutcomeAt: null,
    },
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  });

  it("should return no match when there are no rules", () => {
    const result = engine.evaluate(mockContext(), []);
    expect(result.matched).toBe(false);
  });

  it("should ignore disabled rules", () => {
    const rule = mockRule({ enabled: false, match: { stageName: "build" } as RemediationRuleMatchDTO });
    const result = engine.evaluate(mockContext(), [rule]);
    expect(result.matched).toBe(false);
  });

  it("should match by stageName exactly", () => {
    const rule = mockRule({ match: { stageName: "build" } as RemediationRuleMatchDTO });
    const result = engine.evaluate(mockContext(), [rule]);
    expect(result.matched).toBe(true);
    expect(result.rule?.id).toBe("rule_1");
  });

  it("should not match if stageName differs", () => {
    const rule = mockRule({ match: { stageName: "deploy" } as RemediationRuleMatchDTO });
    const result = engine.evaluate(mockContext(), [rule]);
    expect(result.matched).toBe(false);
  });

  it("should match by exitCode", () => {
    const rule = mockRule({ match: { exitCodes: [1, 2, 3] } as RemediationRuleMatchDTO });
    const result = engine.evaluate(mockContext({ exitCode: 2 }), [rule]);
    expect(result.matched).toBe(true);
  });

  it("should not match if exitCode is not in list", () => {
    const rule = mockRule({ match: { exitCodes: [2, 3] } as RemediationRuleMatchDTO });
    const result = engine.evaluate(mockContext({ exitCode: 1 }), [rule]);
    expect(result.matched).toBe(false);
  });

  it("should match stderrContains substring in tailLogs", () => {
    const rule = mockRule({ match: { stderrContains: ["ERESOLVE unable to resolve"] } as RemediationRuleMatchDTO });
    const result = engine.evaluate(mockContext(), [rule]);
    expect(result.matched).toBe(true);
  });

  it("should not match stderrContains if substring is missing", () => {
    const rule = mockRule({ match: { stderrContains: ["npm ERR! 404"] } as RemediationRuleMatchDTO });
    const result = engine.evaluate(mockContext(), [rule]);
    expect(result.matched).toBe(false);
  });

  it("should respect rule priority (lower number is higher priority)", () => {
    const rule1 = mockRule({ id: "r1", priority: 200, match: { stageName: "build" } as RemediationRuleMatchDTO });
    const rule2 = mockRule({ id: "r2", priority: 50, match: { stageName: "build" } as RemediationRuleMatchDTO });
    
    const result = engine.evaluate(mockContext(), [rule1, rule2]);
    expect(result.matched).toBe(true);
    expect(result.rule?.id).toBe("r2"); // Priority 50 > 200
  });

  it("should match anyPatterns regex against both stageError and tailLogs", () => {
    const rule = mockRule({ match: { anyPatterns: ["command failed.*exit code \\d+"] } as RemediationRuleMatchDTO });
    const result = engine.evaluate(mockContext(), [rule]);
    expect(result.matched).toBe(true);
  });
});
