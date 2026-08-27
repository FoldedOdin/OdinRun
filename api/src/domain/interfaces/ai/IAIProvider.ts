import type { AIContext } from "./AIContext.js";
import type { Diagnosis } from "../../models/ai/Diagnosis.js";

export interface IAIProvider {
  diagnose(context: AIContext): Promise<Diagnosis>;
}
