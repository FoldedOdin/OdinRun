export interface Diagnosis {
  confidence: number;
  category: string;
  summary: string;
  explanation: string;
  probableCause: string;
  suggestedActions: string[];
  commands: string[];
}
