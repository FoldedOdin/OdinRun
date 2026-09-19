import type { ReactElement } from "react";
import { useCallback, useState } from "react";
import { apiGetJson, apiPostJson } from "../api/client";
import { Bot, Zap, RefreshCw, Wand2, CheckCircle2, ChevronDown, ChevronUp, AlertCircle } from "lucide-react";

type StageStatus = "pending" | "running" | "success" | "failed" | "skipped";

interface AIDiagnosisPayload {
  diagnosis?: {
    confidence: number;
    category: string;
    summary: string;
    explanation: string;
    probableCause: string;
    suggestedActions: string[];
    commands: string[];
  };
  provider?: string;
  model?: string;
}

export interface DiagnosisCardProps {
  runId: string;
  stageName: string;
  status: StageStatus;
}

export default function DiagnosisCard(props: DiagnosisCardProps): ReactElement {
  const { runId, stageName, status } = props;
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [aiData, setAiData] = useState<AIDiagnosisPayload | undefined>(undefined);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(undefined);
    try {
      const aiPath = `/api/runs/${runId}/stages/${encodeURIComponent(stageName)}/ai-diagnosis`;
      const res = await apiGetJson(aiPath);
      if (res && typeof res === "object" && "diagnosis" in res && res.diagnosis) {
        setAiData(res as AIDiagnosisPayload);
      } else {
        setError("No AI diagnosis available yet.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load AI diagnosis");
    } finally {
      setLoading(false);
    }
  }, [runId, stageName]);

  const handleToggle = (): void => {
    if (!open) {
      setOpen(true);
      void load();
    } else {
      setOpen(false);
    }
  };

  return (
    <div className="mt-3 rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 shadow-sm overflow-hidden">
      <button
        type="button"
        className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium text-earth-800 hover:bg-earth-50 transition-colors focus-visible:outline-none focus-visible:bg-earth-50"
        onClick={handleToggle}
      >
        <span className="flex items-center gap-2 font-semibold">
          <Bot className="w-4 h-4 text-earth-700" /> AI Diagnosis
          {status === "failed" ? (
            <span className="ml-1 inline-flex items-center gap-1 rounded-2xl bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700 border border-rose-200">
              <AlertCircle className="w-3 h-3" />
              Failed Stage
            </span>
          ) : null}
        </span>
        <span className="text-earth-500">
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </span>
      </button>

      {open ? (
        <div className="border-t border-earth-200 p-4 space-y-4 text-sm text-earth-800 bg-earth-50/50">
          {loading ? (
            <div className="flex items-center space-x-2 text-earth-600">
              <span className="h-4 w-4 rounded-full border-2 border-earth-400 border-t-transparent animate-spin"></span>
              <span>Consulting AI Model...</span>
            </div>
          ) : null}

          {error !== undefined && !loading && !aiData ? (
            <p className="text-xs text-earth-600 italic">{error}</p>
          ) : null}

          {aiData?.diagnosis && !loading ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-earth-300 pb-3">
                <div>
                  <span className="text-xs text-earth-600 uppercase tracking-wider font-semibold">Category</span>
                  <p className="text-base font-bold text-earth-700">{aiData.diagnosis.category}</p>
                </div>
                <div className="flex items-center gap-2">
                  {aiData.provider && aiData.model ? (
                    <span className="flex items-center gap-1 rounded-2xl bg-earth-100 px-2.5 py-1 text-xs font-mono text-earth-700 border border-earth-300">
                      <Zap className="w-3 h-3" /> {aiData.provider}:{aiData.model}
                    </span>
                  ) : null}
                  <span className="rounded-2xl bg-amber-50 border border-amber-200 px-2.5 py-1 text-xs font-semibold text-amber-700">
                    Confidence: {aiData.diagnosis.confidence}%
                  </span>
                </div>
              </div>

              <div>
                <h5 className="text-xs font-semibold uppercase tracking-wider text-earth-600 mb-1">Summary</h5>
                <p className="text-earth-800">{aiData.diagnosis.summary}</p>
              </div>

              {aiData.diagnosis.probableCause ? (
                <div>
                  <h5 className="text-xs font-semibold uppercase tracking-wider text-earth-600 mb-1">Probable Cause</h5>
                  <p className="font-mono text-xs text-rose-700 bg-rose-50 p-2.5 rounded-2xl border border-rose-100">
                    {aiData.diagnosis.probableCause}
                  </p>
                </div>
              ) : null}

              {aiData.diagnosis.explanation ? (
                <div>
                  <h5 className="text-xs font-semibold uppercase tracking-wider text-earth-600 mb-1">Explanation</h5>
                  <p className="text-xs text-earth-700 leading-relaxed border-l-2 border-earth-300 pl-3 py-0.5">
                    {aiData.diagnosis.explanation}
                  </p>
                </div>
              ) : null}

              {aiData.diagnosis.suggestedActions.length > 0 ? (
                <div>
                  <h5 className="text-xs font-semibold uppercase tracking-wider text-earth-600 mb-1.5">Suggested Actions</h5>
                  <ul className="space-y-1 text-xs text-earth-800">
                    {aiData.diagnosis.suggestedActions.map((action, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>{action}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="pt-4 mt-4 flex items-center justify-between border-t border-earth-300">
                <button
                  type="button"
                  className="text-xs font-medium text-earth-700 hover:text-earth-800 hover:underline flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400 rounded"
                  onClick={() => void load()}
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Refresh Diagnosis
                </button>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-2xl bg-earth-700 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition-all hover:bg-earth-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400 focus-visible:ring-offset-2"
                  onClick={() => {
                    void (async () => {
                      try {
                        const pattern = aiData.diagnosis?.category || "ai_generated_pattern";
                        await apiPostJson("/api/remediation/rules", {
                          name: `Auto-Remediate: ${pattern}`,
                          enabled: true,
                          match: {
                            pipelineId: null,
                            stageName: stageName,
                            anyPatterns: [pattern.toLowerCase().replace(/[^a-z0-9]/g, "_")],
                            anyHintSubstrings: [],
                          },
                          action: { type: "retry", maxAttempts: 3, backoffSeconds: 10 },
                          auto: { enabled: true, minAttempts: 5, disableBelowSuccessRate: 0.2 },
                        });
                        alert("Remediation rule created successfully! It will now auto-apply to future failures matching this pattern.");
                      } catch (err) {
                        alert(`Failed to create rule: ${err instanceof Error ? err.message : String(err)}`);
                      }
                    })();
                  }}
                >
                  <Wand2 className="w-3.5 h-3.5" /> Automate with Rule
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
