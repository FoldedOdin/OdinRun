import type { IAIProvider } from "../../../domain/interfaces/ai/IAIProvider.js";
import type { AIContext } from "../../../domain/interfaces/ai/AIContext.js";
import type { Diagnosis } from "../../../domain/models/ai/Diagnosis.js";
import { PromptBuilder } from "../PromptBuilder.js";

export class OpenAIProvider implements IAIProvider {
  constructor(private readonly apiKey: string, private readonly endpoint?: string, private readonly modelName?: string) {}

  async diagnose(context: AIContext): Promise<Diagnosis> {
    const endpoint = this.endpoint ?? "https://api.openai.com/v1/chat/completions";
    const model = this.modelName ?? "gpt-4o-mini";

    const prompt = await PromptBuilder.buildPrompt("diagnose-v1.md", context);

    const body = {
      model,
      temperature: 0.2,
      response_format: { type: "json_object" },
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
    };

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      throw new Error(`OpenAI API error: ${res.statusText}`);
    }

    const json: any = await res.json();
    const content = json.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error("No content returned from OpenAI");
    }

    try {
      const parsed = JSON.parse(content);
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
      throw new Error(`Failed to parse Diagnosis JSON: ${e.message}`);
    }
  }
}
