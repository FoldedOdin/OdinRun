import type { ReactElement } from "react";
import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import { apiGetJson, apiPostJson } from "../api/client";
import { Bot } from "lucide-react";

interface AIHistoryRecord {
  id: string;
  runId: string;
  stageName: string;
  failureContext?: {
    pipelineId: string;
  };
  diagnosis?: {
    category: string;
    confidence: number;
    summary: string;
    probableCause: string;
    explanation: string;
  };
  recoveryDecision?: {
    action: string;
    command?: string;
  };
  isExecuted: boolean;
  isSuccessful?: boolean;
  createdAt: number;
}

export default function AiHistory(): ReactElement {
  const [params, setParams] = useSearchParams();
  const pipelineId = params.get("pipelineId") ?? "";
  const navigate = useNavigate();
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const [history, setHistory] = useState<AIHistoryRecord[] | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);
  const [pipelineIds, setPipelines] = useState<string[]>([]);

  useEffect(() => {
    void apiGetJson("/api/analytics/pipelines")
      .then((res: unknown) => {
        const obj = (res && typeof res === "object" ? res : {}) as { pipelines?: string[] };
        setPipelines(obj.pipelines ?? []);
      })
      .catch(() => undefined);
  }, []);

  const load = useCallback(async (): Promise<void> => {
    setError(undefined);
    try {
      const q = pipelineId ? `?pipelineId=${encodeURIComponent(pipelineId)}` : "";
      const res = await apiGetJson(`/api/remediation/ai-history${q}`);
      const data = res as { history: AIHistoryRecord[] };
      setHistory(data.history);
    } catch (err) {
      setError(err instanceof Error ? err.message : "unknown error");
      setHistory(undefined);
    }
  }, [pipelineId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-latte-950">AI Remediation History</h2>
          <p className="text-sm text-latte-600 mt-1">View past AI diagnoses and recovery actions.</p>
        </div>
        <Link
          className="rounded-2xl border border-latte-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 px-4 py-2 text-sm font-medium text-latte-800 hover:bg-latte-50 shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-latte-400"
          to="/dashboard"
        >
          Dashboard
        </Link>
      </div>

      <div className="rounded-2xl border border-latte-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-5 shadow-sm">
        <label className="block text-sm font-medium text-latte-800" htmlFor="pipelineId">
          Pipeline ID (optional)
        </label>
        <div className="mt-2 flex flex-wrap gap-3">
          <input
            id="pipelineId"
            list="pipelines-list"
            className="min-w-[260px] flex-1 rounded-2xl border border-latte-300 bg-latte-50 px-4 py-2 text-sm text-latte-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-latte-400"
            placeholder="e.g. owner/repo"
            defaultValue={pipelineId}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                const v = (e.target as HTMLInputElement).value.trim();
                setParams(v ? { pipelineId: v } : {});
              }
            }}
          />
          <datalist id="pipelines-list">
            {pipelineIds.map((id) => (
              <option key={id} value={id} />
            ))}
          </datalist>
          <button
            type="button"
            className="rounded-2xl bg-latte-700 px-5 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-latte-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-latte-400 focus-visible:ring-offset-2"
            onClick={() => {
              const el = document.getElementById("pipelineId") as HTMLInputElement | null;
              const v = el?.value.trim() ?? "";
              setParams(v ? { pipelineId: v } : {});
            }}
          >
            Load
          </button>
          <button
            type="button"
            className="rounded-2xl border border-latte-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 px-4 py-2 text-sm font-medium text-latte-800 shadow-sm transition-colors hover:bg-latte-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-latte-400"
            onClick={() => void load()}
          >
            Refresh
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          {error}
        </div>
      ) : null}

      {history === undefined ? (
        <p className="text-sm text-latte-600">Loading…</p>
      ) : history.length === 0 ? (
        <p className="text-sm text-latte-600 bg-latte-50 rounded-2xl p-4 border border-latte-300 text-center">
          No remediation history found.
        </p>
      ) : (
        <div className="space-y-4">
          {history.map((record) => (
            <div key={record.id} className="rounded-2xl border border-latte-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-5 shadow-sm">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-4 border-b border-latte-200 pb-4">
                <div>
                  <h3 className="text-lg font-medium text-latte-950 flex items-center gap-2">
                    <span className="text-latte-600">Run:</span>
                    <Link to={`/runs/${record.runId}`} className="text-latte-700 hover:text-latte-800 hover:underline">
                      {record.runId}
                    </Link>
                  </h3>
                  <div className="mt-1 text-sm text-latte-700">
                    <span className="text-latte-600 font-medium">Stage:</span> <span className="text-latte-950 font-mono font-medium">{record.stageName}</span> | 
                    <span className="text-latte-600 font-medium ml-2">Pipeline:</span> <span className="text-latte-950">{record.failureContext?.pipelineId ?? 'unknown'}</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-medium text-latte-600">
                    {new Date(record.createdAt).toLocaleString()}
                  </div>
                  {record.isExecuted && (
                    <div className="mt-2 inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                      <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                      Executed
                    </div>
                  )}
                </div>
              </div>

              {record.diagnosis && (
                <div className="mb-4 rounded-2xl border border-latte-200 bg-latte-50 p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-latte-950 flex items-center gap-2">
                      <Bot className="w-4 h-4 text-latte-700" />
                      AI Diagnosis
                    </h4>
                    <span className="text-xs font-medium text-amber-700 bg-amber-100 px-2.5 py-1 rounded-2xl border border-amber-200">
                      Confidence: {record.diagnosis.confidence}%
                    </span>
                  </div>
                  <div className="space-y-2 text-sm text-latte-700">
                    <p><strong className="text-latte-950 font-medium">Category:</strong> {record.diagnosis.category}</p>
                    <p><strong className="text-latte-950 font-medium">Summary:</strong> {record.diagnosis.summary}</p>
                    <p><strong className="text-latte-950 font-medium">Probable Cause:</strong> {record.diagnosis.probableCause}</p>
                    <p className="mt-2 text-xs italic text-latte-600 border-l-2 border-latte-400 pl-3 py-1">
                      {record.diagnosis.explanation}
                    </p>
                  </div>
                </div>
              )}

              {record.recoveryDecision && (
                <div className="rounded-2xl border border-latte-200 bg-latte-50 p-4">
                  <h4 className="text-sm font-semibold text-latte-900 mb-3">Recovery Action</h4>
                  <div className="flex items-center gap-2 mb-3">
                    {record.recoveryDecision.action.toLowerCase() === "retry" ? (
                      <button
                        type="button"
                        disabled={retryingId === record.id}
                        onClick={async () => {
                          try {
                            setRetryingId(record.id);
                            const newRun = (await apiPostJson(`/api/runs/${record.runId}/replay`, {
                              triggeredBy: "ai_remediation"
                            })) as { id: string };
                            navigate(`/runs/${newRun.id}`);
                          } catch (err) {
                            alert(err instanceof Error ? err.message : "Failed to retry run");
                          } finally {
                            setRetryingId(null);
                          }
                        }}
                        className="rounded-2xl bg-white/60 backdrop-blur-md ring-1 ring-white/50 px-3 py-1.5 text-xs font-mono font-medium text-latte-800 border border-latte-200 hover:bg-latte-100 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed uppercase"
                      >
                        {retryingId === record.id ? "RETRYING..." : "RETRY"}
                      </button>
                    ) : (
                      <span className="rounded-2xl bg-white/60 backdrop-blur-md ring-1 ring-white/50 px-3 py-1.5 text-xs font-mono font-medium text-latte-800 border border-latte-200 uppercase shadow-sm">
                        {record.recoveryDecision.action}
                      </span>
                    )}
                  </div>
                  {record.recoveryDecision.command && (
                    <div className="overflow-x-auto rounded-2xl border border-latte-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-3 shadow-inner">
                      <code className="text-xs font-mono text-latte-900">
                        {record.recoveryDecision.command}
                      </code>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
