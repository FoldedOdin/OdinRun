import type { IAIProvider } from "../../../domain/interfaces/ai/IAIProvider.js";
import type { AIContext } from "../../../domain/interfaces/ai/AIContext.js";
import type { Diagnosis } from "../../../domain/models/ai/Diagnosis.js";
import { PromptBuilder } from "../PromptBuilder.js";

export class OllamaProvider implements IAIProvider {
  constructor(private readonly endpoint?: string, private readonly modelName?: string) {}

  async diagnose(context: AIContext): Promise<Diagnosis> {
    let endpoint = this.endpoint ?? "http://localhost:11434/api/chat";
    if (!endpoint.endsWith("/api/chat")) {
      endpoint = endpoint.replace(/\/+$/, "") + "/api/chat";
    }
    const model = this.modelName ?? "llama3.1";

    const prompt = await PromptBuilder.buildPrompt("diagnose-v1.md", context);

    const body = {
      model,
      format: "json",
      options: {
        temperature: 0.2,
      },
      messages: [
        {
          role: "system",
          content: "You are an AI diagnostic assistant for a CI/CD system. You must output valid JSON.",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
      stream: false,
    };

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      throw new Error(`Ollama API error: ${res.statusText}`);
    }

    const json = (await res.json()) as { message?: { content?: string } };
    const content = json.message?.content;
    if (!content) {
      throw new Error("No content returned from Ollama");
    }

    try {
      const cleaned = content.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
      const parsed = JSON.parse(cleaned);
      return {
        confidence: Number(parsed.confidence) || 0,
        category: String(parsed.category || "Unknown"),
        summary: String(parsed.summary || ""),
        explanation: String(parsed.explanation || ""),
        probableCause: String(parsed.probableCause || ""),
        suggestedActions: Array.isArray(parsed.suggestedActions) ? parsed.suggestedActions : [],
        commands: Array.isArray(parsed.commands) ? parsed.commands : [],
      };
    } catch (e: any) {
      console.error("[OllamaProvider] JSON parse error on raw content:", content);
      throw new Error(`Failed to parse Diagnosis JSON: ${e.message}`);
    }
  }
}
