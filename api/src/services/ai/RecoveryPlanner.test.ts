import { describe, it, expect } from "vitest";
import { SafetyPolicy } from "./SafetyPolicy.js";
import { RecoveryPlanner } from "./RecoveryPlanner.js";
import type { Diagnosis } from "../../domain/models/ai/Diagnosis.js";

describe("SafetyPolicy", () => {
  it("should allow safe commands", () => {
    expect(SafetyPolicy.isCommandAllowed("npm install")).toBe(true);
    expect(SafetyPolicy.isCommandAllowed("npm install --legacy-peer-deps")).toBe(true);
    expect(SafetyPolicy.isCommandAllowed("go mod tidy")).toBe(true);
  });

  it("should block unknown commands", () => {
    expect(SafetyPolicy.isCommandAllowed("echo 'hello'")).toBe(false);
    expect(SafetyPolicy.isCommandAllowed("git push")).toBe(false);
  });

  it("should block denied commands even if prefixed with allowed", () => {
    expect(SafetyPolicy.isCommandAllowed("npm install; rm -rf /")).toBe(false);
  });
});

describe("RecoveryPlanner", () => {
  it("should plan a command action if safe", () => {
    const diag: Diagnosis = {
      confidence: 90,
      category: "test",
      summary: "test",
      explanation: "test",
      probableCause: "test",
      suggestedActions: [],
      commands: ["npm install"],
    };
    
    const decision = RecoveryPlanner.createPlan(diag, 0, ["npm"]);
    expect(decision).toEqual({
      action: "command",
      attemptNumber: 0,
      maxAttempts: 3,
      backoffSeconds: 5,
      command: "npm install",
      approved: false,
      humanApprovalMode: "suggested",
    });
  });

  it("should abort (return null) if command is unsafe", () => {
    const diag: Diagnosis = {
      confidence: 90,
      category: "test",
      summary: "test",
      explanation: "test",
      probableCause: "test",
      suggestedActions: [],
      commands: ["rm -rf node_modules"],
    };
    
    const decision = RecoveryPlanner.createPlan(diag, 0);
    expect(decision).toBeNull();
  });
});
