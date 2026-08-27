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
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">AI Remediation History</h2>
          <p className="text-sm text-slate-500 mt-1">View past AI diagnoses and recovery actions.</p>
        </div>
        <Link
          className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-storm-400"
          to="/dashboard"
        >
          Dashboard
        </Link>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <label className="block text-sm font-medium text-slate-700" htmlFor="pipelineId">
          Pipeline ID (optional)
        </label>
        <div className="mt-2 flex flex-wrap gap-3">
          <input
            id="pipelineId"
            list="pipelines-list"
            className="min-w-[260px] flex-1 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-storm-400"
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
            className="rounded-lg bg-storm-600 px-5 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-storm-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-storm-400 focus-visible:ring-offset-2"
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
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-storm-400"
            onClick={() => void load()}
          >
            Refresh
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          {error}
        </div>
      ) : null}

      {history === undefined ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : history.length === 0 ? (
        <p className="text-sm text-slate-500 bg-slate-50 rounded-xl p-4 border border-slate-200 text-center">
          No remediation history found.
        </p>
      ) : (
        <div className="space-y-4">
          {history.map((record) => (
            <div key={record.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-lg font-medium text-slate-900 flex items-center gap-2">
                    <span className="text-slate-500">Run:</span>
                    <Link to={`/runs/${record.runId}`} className="text-storm-600 hover:text-storm-700 hover:underline">
                      {record.runId}
                    </Link>
                  </h3>
                  <div className="mt-1 text-sm text-slate-600">
                    <span className="text-slate-500 font-medium">Stage:</span> <span className="text-slate-900 font-mono font-medium">{record.stageName}</span> | 
                    <span className="text-slate-500 font-medium ml-2">Pipeline:</span> <span className="text-slate-900">{record.failureContext?.pipelineId ?? 'unknown'}</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-medium text-slate-500">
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
                <div className="mb-4 rounded-xl border border-slate-100 bg-slate-50 p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                      <Bot className="w-4 h-4 text-storm-600" />
                      AI Diagnosis
                    </h4>
                    <span className="text-xs font-medium text-amber-700 bg-amber-100 px-2.5 py-1 rounded-md border border-amber-200">
                      Confidence: {record.diagnosis.confidence}%
                    </span>
                  </div>
                  <div className="space-y-2 text-sm text-slate-600">
                    <p><strong className="text-slate-900 font-medium">Category:</strong> {record.diagnosis.category}</p>
                    <p><strong className="text-slate-900 font-medium">Summary:</strong> {record.diagnosis.summary}</p>
                    <p><strong className="text-slate-900 font-medium">Probable Cause:</strong> {record.diagnosis.probableCause}</p>
                    <p className="mt-2 text-xs italic text-slate-500 border-l-2 border-slate-300 pl-3 py-1">
                      {record.diagnosis.explanation}
                    </p>
                  </div>
                </div>
              )}

              {record.recoveryDecision && (
                <div className="rounded-xl border border-storm-200 bg-storm-50 p-4">
                  <h4 className="text-sm font-semibold text-storm-800 mb-3">Recovery Action</h4>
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
                        className="rounded-lg bg-white px-3 py-1.5 text-xs font-mono font-medium text-storm-700 border border-storm-200 hover:bg-storm-100 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed uppercase"
                      >
                        {retryingId === record.id ? "RETRYING..." : "RETRY"}
                      </button>
                    ) : (
                      <span className="rounded-lg bg-white px-3 py-1.5 text-xs font-mono font-medium text-storm-700 border border-storm-200 uppercase shadow-sm">
                        {record.recoveryDecision.action}
                      </span>
                    )}
                  </div>
                  {record.recoveryDecision.command && (
                    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white p-3 shadow-inner">
                      <code className="text-xs font-mono text-slate-800">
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
