import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import type { AIContext } from "../../domain/interfaces/ai/AIContext.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export class PromptBuilder {
  /**
   * Loads a template by name (e.g. "diagnose-v1.md") and injects variables.
   */
  static async buildPrompt(templateName: string, context: AIContext): Promise<string> {
    const templatePath = path.join(__dirname, "prompts", templateName);
    
    let template = "";
    try {
      template = await fs.readFile(templatePath, "utf-8");
    } catch (err: any) {
      throw new Error(`Failed to load prompt template '${templateName}': ${err.message}`);
    }

    let historicalFixesStr = "None";
    if (context.historicalFixes && context.historicalFixes.length > 0) {
      historicalFixesStr = context.historicalFixes
        .map(f => `- Command: \`${f.command}\` | Confidence Score: ${f.confidenceScore} | Success Rate: ${f.successRate}% (${f.attempts} attempts)`)
        .join("\n");
    }

    return template
      .replace("{{STAGE_NAME}}", context.stageName)
      .replace("{{EXIT_CODE}}", context.exitCode !== undefined ? String(context.exitCode) : "N/A")
      .replace("{{STAGE_ERROR}}", context.stageError || "None")
      .replace("{{ATTEMPT_COUNT}}", String(context.attemptCount))
      .replace("{{LOGS}}", context.tailLogs)
      .replace("{{ARTIFACTS}}", JSON.stringify(context.artifacts, null, 2))
      .replace("{{HISTORICAL_FIXES}}", historicalFixesStr);
  }
}
