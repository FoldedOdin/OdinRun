import type { IAIProvider } from "../../../domain/interfaces/ai/IAIProvider.js";
import type { AIContext } from "../../../domain/interfaces/ai/AIContext.js";
import type { Diagnosis } from "../../../domain/models/ai/Diagnosis.js";

export class MockProvider implements IAIProvider {
  async diagnose(context: AIContext): Promise<Diagnosis> {
    if (context.tailLogs.includes("OOM") || context.exitCode === 137) {
      return {
        confidence: 97,
        category: "Resource Exhaustion",
        summary: "Process was killed due to Out Of Memory (OOM).",
        explanation: "The operating system sent a SIGKILL (exit code 137) because the process exceeded its memory limits.",
        probableCause: "A memory leak or insufficient memory allocation for this stage.",
        suggestedActions: ["Increase memory limits for this stage."],
        commands: ["echo 'Mock: Increase memory'"],
      };
    }

    if (context.tailLogs.includes("npm ERR! ERESOLVE")) {
      return {
        confidence: 95,
        category: "Dependency Conflict",
        summary: "NPM failed to resolve peer dependencies.",
        explanation: "There is a conflicting peer dependency required by a newly installed package.",
        probableCause: "Incompatible package versions in package.json.",
        suggestedActions: ["Use --legacy-peer-deps to bypass strict resolution."],
        commands: ["npm install --legacy-peer-deps"],
      };
    }

    return {
      confidence: 50,
      category: "Unknown",
      summary: "Could not determine the exact cause of failure.",
      explanation: "No specific error signature was matched in the logs.",
      probableCause: "Unknown",
      suggestedActions: ["Inspect the full logs manually."],
      commands: ["retry"],
    };
  }
}
