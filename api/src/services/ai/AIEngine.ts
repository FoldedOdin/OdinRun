import type { FailureContextDTO } from "../../domain/dto/failureContext.dto.js";
import type { AIContext } from "../../domain/interfaces/ai/AIContext.js";
import type { IAIProvider } from "../../domain/interfaces/ai/IAIProvider.js";
import type { RecoveryActionDecision } from "../remediation/RecoveryActions.js";
import { SecretRedactor } from "./SecretRedactor.js";
import { preprocessLogsForDiagnosis } from "./LogPreprocessor.js";
import { MockProvider } from "./providers/MockProvider.js";
import { OpenAIProvider } from "./providers/OpenAIProvider.js";
import { OllamaProvider } from "./providers/OllamaProvider.js";
import { RecoveryPlanner } from "./RecoveryPlanner.js";
import type { IPersistenceAdapter } from "../../domain/interfaces/database/IPersistenceAdapter.js";
import type { AIHistoryRecordDTO } from "../../domain/dto/aiHistory.dto.js";
import { FailureFingerprint } from "./FailureFingerprint.js";

export class AIEngine {
  constructor(private readonly persistence?: IPersistenceAdapter) {}

  private async getProviderAndModel(): Promise<{ provider: IAIProvider, providerName: string, modelName: string }> {
    let aiProvider = process.env.PIPELINEOS_AI_PROVIDER;
    let openAiKey = process.env.OPENAI_API_KEY;
    let openAiUrl = process.env.OPENAI_API_URL;
    let openAiModel = process.env.OPENAI_API_MODEL;
    let ollamaUrl = process.env.OLLAMA_API_URL;
    let ollamaModel = process.env.OLLAMA_API_MODEL;

    // Override with DB settings if available
    if (this.persistence) {
      const dbProvider = await this.persistence.settingsRepository.get<string>("PIPELINEOS_AI_PROVIDER");
      if (dbProvider) aiProvider = dbProvider;

      const dbOpenAiKey = await this.persistence.settingsRepository.get<string>("OPENAI_API_KEY");
      if (dbOpenAiKey) openAiKey = dbOpenAiKey;

      const dbOpenAiUrl = await this.persistence.settingsRepository.get<string>("OPENAI_API_URL");
      if (dbOpenAiUrl) openAiUrl = dbOpenAiUrl;

      const dbOpenAiModel = await this.persistence.settingsRepository.get<string>("OPENAI_API_MODEL");
      if (dbOpenAiModel) openAiModel = dbOpenAiModel;

      const dbOllamaUrl = await this.persistence.settingsRepository.get<string>("OLLAMA_API_URL");
      if (dbOllamaUrl) ollamaUrl = dbOllamaUrl;

      const dbOllamaModel = await this.persistence.settingsRepository.get<string>("OLLAMA_API_MODEL");
      if (dbOllamaModel) ollamaModel = dbOllamaModel;
    }

    aiProvider = aiProvider || "mock";
    let provider: IAIProvider;
    const providerName = aiProvider;
    let modelName = "mock";

    if (aiProvider.toLowerCase() === "openai") {
      if (!openAiKey) {
        throw new Error("OPENAI_API_KEY is required when using the openai provider.");
      }
      provider = new OpenAIProvider(openAiKey, openAiUrl, openAiModel);
      modelName = openAiModel || "mock";
    } else if (aiProvider.toLowerCase() === "ollama") {
      provider = new OllamaProvider(ollamaUrl, ollamaModel);
      modelName = ollamaModel || "mock";
    } else {
      provider = new MockProvider();
    }

    return { provider, providerName, modelName };
  }

  async process(context: FailureContextDTO): Promise<RecoveryActionDecision | null> {
    const { provider, providerName, modelName } = await this.getProviderAndModel();

    // 1. Prepare extra secrets to redact (e.g., from environment variables ending in TOKEN, KEY, SECRET, PASSWORD)
    const extraSecrets: string[] = [];
    if (context.environment) {
      for (const [key, val] of Object.entries(context.environment)) {
        if (/TOKEN|KEY|SECRET|PASSWORD|AUTH|CREDENTIAL/i.test(key) && val) {
          extraSecrets.push(val);
        }
      }
    }

    // 2. Redact logs & constrain context window for LLM providers
    const redactedLogs = SecretRedactor.redact(context.tailLogs || "", extraSecrets);
    const { processedLogs } = preprocessLogsForDiagnosis(redactedLogs, {
      tailLines: 150,
      maxChars: 10_000,
      stageName: context.stageName,
      exitCode: context.exitCode,
    });

    // 3. Compute Failure Fingerprint
    const fingerprint = FailureFingerprint.compute(
      context.stageName,
      context.exitCode,
      context.tailLogs
    );

    // 4. Fetch Historical Fixes
    let historicalFixes: { command: string; confidenceScore: number; successRate: number; attempts: number }[] = [];
    if (this.persistence && context.pipelineId) {
      try {
        const pastRecords = await this.persistence.aiHistoryRepository.findByFingerprint(
          context.pipelineId,
          fingerprint
        );
        // Group by command and calculate success rate & confidence score
        const stats: Record<string, { success: number; total: number }> = {};
        for (const record of pastRecords) {
          if (record.isExecuted && record.recoveryDecision?.command) {
            const cmd = record.recoveryDecision.command;
            if (!stats[cmd]) stats[cmd] = { success: 0, total: 0 };
            stats[cmd].total += 1;
            if (record.isSuccessful) stats[cmd].success += 1;
          }
        }
        
        historicalFixes = Object.entries(stats).map(([command, s]) => {
          const successRate = s.success / s.total;
          const confidenceScore = successRate * Math.log(s.total + 1);
          return {
            command,
            confidenceScore: parseFloat(confidenceScore.toFixed(2)),
            successRate: Math.round(successRate * 100),
            attempts: s.total
          };
        });
        
        // Sort by confidenceScore descending
        historicalFixes.sort((a, b) => b.confidenceScore - a.confidenceScore);
        
      } catch (err) {
        console.error("[AIEngine] Failed to fetch historical fixes:", err);
      }
    }

    // 4. Build AI Context
    const aiContext: AIContext = {
      runId: context.runId,
      pipelineId: context.pipelineId || "unknown",
      stageName: context.stageName,
      exitCode: context.exitCode,
      stageError: context.stageError,
      tailLogs: processedLogs,
      attemptCount: context.attemptCount,
      artifacts: context.artifacts || [],
      historicalFixes: historicalFixes.length > 0 ? historicalFixes : undefined,
    };

    try {
      // 5. Get Diagnosis
      const startTime = Date.now();
      const diagnosis = await provider.diagnose(aiContext);
      const latencyMs = Date.now() - startTime;

      // 6. Build Recovery Plan
      const decision = RecoveryPlanner.createPlan(
        diagnosis, 
        context.attemptCount, 
        context.runnerCapabilities || []
      );

      // 7. Store AI History
      if (this.persistence) {
        const record: AIHistoryRecordDTO = {
          id: `aih_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
          runId: context.runId,
          stageName: context.stageName,
          failureContext: context,
          diagnosis,
          recoveryDecision: decision,
          isExecuted: false,
          failureFingerprint: fingerprint,
          provider: providerName,
          model: modelName,
          temperature: 0.2, // Assuming standard temperature for now
          promptVersion: "v1", // Hardcoded for now
          latencyMs,
          // tokenCount could be fetched if provider returns it
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        await this.persistence.aiHistoryRepository.create(record);
      }
      
      return decision;
    } catch (e: any) {
      console.error(`[AIEngine] Failed to generate diagnosis: ${e.message}`);
      return null;
    }
  }
}
