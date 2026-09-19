import type { ReactElement } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiDelete, apiGetJson, apiPostJson } from "../api/client";

interface Rule {
  id: string;
  enabled: boolean;
  name: string;
  match: {
    pipelineId: string | null;
    stageName: string | null;
    anyPatterns: string[];
    anyHintSubstrings: string[];
  };
  action: { type: "retry" | "retry_stage" | "command" | "cleanup"; maxAttempts: number; backoffSeconds: number };
  auto: { enabled: boolean; minAttempts: number; disableBelowSuccessRate: number };
  stats: { attempts: number; saves: number; failures: number; successRate: number };
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asBool(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === "string");
}

function parseRules(payload: unknown): Rule[] {
  if (typeof payload !== "object" || payload === null) return [];
  const raw = (payload as Record<string, unknown>).rules;
  if (!Array.isArray(raw)) return [];
  const out: Rule[] = [];
  for (const r of raw) {
    if (typeof r !== "object" || r === null) continue;
    const o = r as Record<string, unknown>;
    const id = asString(o.id);
    const name = asString(o.name);
    if (!id || !name) continue;
    const enabled = o.enabled !== false;
    const matchRaw =
      typeof o.match === "object" && o.match !== null ? (o.match as Record<string, unknown>) : {};
    const actionRaw =
      typeof o.action === "object" && o.action !== null
        ? (o.action as Record<string, unknown>)
        : null;
    const autoRaw =
      typeof o.auto === "object" && o.auto !== null ? (o.auto as Record<string, unknown>) : {};
    const statsRaw =
      typeof o.stats === "object" && o.stats !== null ? (o.stats as Record<string, unknown>) : {};
    const maxAttempts = asNumber(actionRaw?.maxAttempts) ?? 1;
    const backoffSeconds = asNumber(actionRaw?.backoffSeconds) ?? 0;
    const actionType = (actionRaw?.type as any) ?? "retry";
    out.push({
      id,
      enabled,
      name,
      match: {
        pipelineId: asString(matchRaw.pipelineId),
        stageName: asString(matchRaw.stageName),
        anyPatterns: asStringArray(matchRaw.anyPatterns),
        anyHintSubstrings: asStringArray(matchRaw.anyHintSubstrings),
      },
      action: {
        type: actionType,
        maxAttempts,
        backoffSeconds,
      },
      auto: {
        enabled: asBool(autoRaw.enabled) ?? false,
        minAttempts: asNumber(autoRaw.minAttempts) ?? 10,
        disableBelowSuccessRate: asNumber(autoRaw.disableBelowSuccessRate) ?? 0.2,
      },
      stats: {
        attempts: asNumber(statsRaw.attempts) ?? 0,
        saves: asNumber(statsRaw.saves) ?? 0,
        failures: asNumber(statsRaw.failures) ?? 0,
        successRate: asNumber(statsRaw.successRate) ?? 0,
      },
    });
  }
  return out;
}

export default function RemediationRules(): ReactElement {
  const [params, setParams] = useSearchParams();
  const pipelineId = params.get("pipelineId") ?? "";

  const [rules, setRules] = useState<Rule[] | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);
  const [creating, setCreating] = useState(false);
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
      const raw = await apiGetJson(`/api/remediation/rules${q}`);
      setRules(parseRules(raw));
    } catch (err) {
      setError(err instanceof Error ? err.message : "unknown error");
      setRules(undefined);
    }
  }, [pipelineId]);

  useEffect(() => {
    void load();
  }, [load]);

  const sorted = useMemo(() => {
    if (!rules) return [];
    return [...rules].sort(
      (a, b) => b.stats.successRate - a.stats.successRate || b.stats.attempts - a.stats.attempts,
    );
  }, [rules]);

  // Calculated metrics
  const summaryMetrics = useMemo(() => {
    if (!rules || rules.length === 0) {
      return { total: 0, active: 0, isolated: 0, avgSuccessRate: 0 };
    }
    const total = rules.length;
    const active = rules.filter((r) => r.enabled).length;
    const isolated = rules.filter(
      (r) =>
        !r.enabled &&
        r.auto.enabled &&
        r.stats.attempts >= r.auto.minAttempts &&
        r.stats.successRate < r.auto.disableBelowSuccessRate,
    ).length;
    const totalAttempts = rules.reduce((acc, r) => acc + r.stats.attempts, 0);
    const totalSaves = rules.reduce((acc, r) => acc + r.stats.saves, 0);
    const avgSuccessRate = totalAttempts > 0 ? (totalSaves / totalAttempts) * 100 : 0;
    return { total, active, isolated, avgSuccessRate };
  }, [rules]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-earth-950">Remediation Rules</h2>
          <p className="text-sm text-earth-600 mt-1">
            Track historical success rates and isolate ineffective auto-remediation rules.
          </p>
        </div>
        <Link
          className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 px-4 py-2 text-sm font-medium text-earth-800 transition-colors hover:bg-earth-50 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400"
          to="/dashboard"
        >
          Dashboard
        </Link>
      </div>

      {/* Overview KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-earth-600">Total Rules</div>
          <div className="mt-2 text-3xl font-bold text-earth-950">{summaryMetrics.total}</div>
        </div>
        <div className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-earth-600">Active Rules</div>
          <div className="mt-2 text-3xl font-bold text-emerald-600">{summaryMetrics.active}</div>
        </div>
        <div className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-earth-600">
            Auto-Isolated Rules
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-rose-600">{summaryMetrics.isolated}</span>
            <span className="text-xs text-earth-600 font-medium">Below threshold</span>
          </div>
        </div>
        <div className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-earth-600">
            Avg Success Rate
          </div>
          <div className="mt-2 text-3xl font-bold text-earth-700">
            {summaryMetrics.avgSuccessRate.toFixed(1)}%
          </div>
        </div>
      </div>

      {/* Filter / Search Bar */}
      <div className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-5 shadow-sm">
        <label className="block text-sm font-medium text-earth-800" htmlFor="pipelineId">
          Filter by Pipeline ID
        </label>
        <div className="mt-2 flex flex-wrap gap-3">
          <input
            id="pipelineId"
            list="pipelines-list"
            className="min-w-[260px] flex-1 rounded-2xl border border-earth-300 bg-earth-50 px-4 py-2 text-sm text-earth-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400"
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
            className="rounded-2xl bg-earth-700 px-5 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-earth-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400"
            onClick={() => {
              const el = document.getElementById("pipelineId") as HTMLInputElement | null;
              const v = el?.value.trim() ?? "";
              setParams(v ? { pipelineId: v } : {});
            }}
          >
            Filter
          </button>
          <button
            type="button"
            className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 px-4 py-2 text-sm font-medium text-earth-800 shadow-sm transition-colors hover:bg-earth-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400"
            onClick={() => void load()}
          >
            Refresh
          </button>
        </div>
      </div>

      {error !== undefined ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          {error}
        </div>
      ) : null}

      <div className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold text-earth-950">Rule Configuration & Efficiency</h3>
            <p className="text-sm text-earth-600 mt-1">
              Rules with success rates below threshold will be isolated automatically.
            </p>
          </div>
          <button
            type="button"
            className="rounded-2xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            disabled={creating}
            onClick={() => {
              setCreating(true);
              void (async () => {
                try {
                  await apiPostJson("/api/remediation/rules", {
                    name: `Retry network timeouts${pipelineId ? ` (${pipelineId})` : ""}`,
                    enabled: true,
                    match: {
                      pipelineId: pipelineId || null,
                      stageName: null,
                      anyPatterns: ["network_or_timeout"],
                      anyHintSubstrings: [],
                    },
                    action: { type: "retry", maxAttempts: 2, backoffSeconds: 5 },
                    auto: { enabled: true, minAttempts: 10, disableBelowSuccessRate: 0.2 },
                  });
                  await load();
                } catch (err) {
                  setError(err instanceof Error ? err.message : "unknown error");
                } finally {
                  setCreating(false);
                }
              })();
            }}
          >
            + Add Network Retry Rule
          </button>
        </div>
      </div>

      {rules === undefined ? (
        <p className="text-sm text-earth-600">Loading rules…</p>
      ) : sorted.length === 0 ? (
        <div className="rounded-2xl border border-earth-300 bg-earth-50 p-8 text-center text-sm text-earth-600">
          No remediation rules found. Create one using the button above.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 shadow-sm">
          <table className="min-w-full text-left text-sm text-earth-800">
            <thead className="bg-earth-50 text-xs font-semibold uppercase text-earth-600 border-b border-earth-300">
              <tr>
                <th className="px-5 py-4">Rule Name</th>
                <th className="px-5 py-4">Status</th>
                <th className="px-5 py-4">Match Scope</th>
                <th className="px-5 py-4">Action</th>
                <th className="px-5 py-4 min-w-[220px]">Success Rate & Confidence</th>
                <th className="px-5 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sorted.map((r) => {
                const isAutoIsolated =
                  !r.enabled &&
                  r.auto.enabled &&
                  r.stats.attempts >= r.auto.minAttempts &&
                  r.stats.successRate < r.auto.disableBelowSuccessRate;

                const successPct = (r.stats.successRate * 100).toFixed(1);
                let barColor = "bg-emerald-500";
                let textColor = "text-emerald-700";
                if (r.stats.successRate < 0.4) {
                  barColor = "bg-rose-500";
                  textColor = "text-rose-700";
                } else if (r.stats.successRate < 0.7) {
                  barColor = "bg-amber-500";
                  textColor = "text-amber-700";
                }

                return (
                  <tr key={r.id} className="hover:bg-earth-50/50 transition-colors">
                    <td className="px-5 py-4">
                      <div className="font-semibold text-earth-950">{r.name}</div>
                      <div className="text-xs text-earth-600 font-mono mt-1">{r.id}</div>
                    </td>
                    <td className="px-5 py-4">
                      {isAutoIsolated ? (
                        <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 border border-rose-200">
                          <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse"></span>
                          Isolated (Low Success)
                        </span>
                      ) : r.enabled ? (
                        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 border border-emerald-200">
                          <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-earth-100 px-2.5 py-1 text-xs font-medium text-earth-700 border border-earth-300">
                          Disabled
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-4 text-xs text-earth-700 space-y-1">
                      <div><span className="text-earth-600 font-medium">Pipeline:</span> {r.match.pipelineId ?? "All"}</div>
                      <div><span className="text-earth-600 font-medium">Stage:</span> {r.match.stageName ?? "All"}</div>
                      <div><span className="text-earth-600 font-medium">Patterns:</span> {r.match.anyPatterns.join(", ") || "—"}</div>
                    </td>
                    <td className="px-5 py-4 text-xs text-earth-800 font-medium">
                      <span className="rounded-2xl bg-earth-100 px-2.5 py-1 border border-earth-300">
                        {r.action.type === "retry" ? `Retry run up to ${r.action.maxAttempts}x (${r.action.backoffSeconds}s delay)`
                        : r.action.type === "retry_stage" ? `Retry stage up to ${r.action.maxAttempts}x (${r.action.backoffSeconds}s delay)`
                        : r.action.type === "command" ? `Run recovery command`
                        : r.action.type === "cleanup" ? `Run cleanup task`
                        : r.action.type.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className={`font-semibold ${textColor}`}>{successPct}% Success</span>
                          <span className="text-earth-600 font-mono text-[11px] font-medium">
                            {r.stats.saves}/{r.stats.attempts} Saves
                          </span>
                        </div>

                        {/* Progress Bar Visualization */}
                        <div className="h-2 w-full rounded-full bg-earth-100 overflow-hidden">
                          <div
                            className={`h-full ${barColor} transition-all duration-500 rounded-full`}
                            style={{ width: `${Math.min(100, Math.max(0, r.stats.attempts > 0 ? r.stats.successRate * 100 : 0))}%` }}
                          ></div>
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-earth-600 pt-1 font-medium">
                          <span>Failures: {r.stats.failures}</span>
                          {r.auto.enabled && (
                            <span className="text-earth-700">
                              Threshold: &lt;{(r.auto.disableBelowSuccessRate * 100).toFixed(0)}%
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button
                        type="button"
                        className="rounded-2xl border border-rose-200 bg-white/60 backdrop-blur-md ring-1 ring-white/50 px-3 py-1.5 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                        onClick={() => {
                          void (async () => {
                            try {
                              await apiDelete(`/api/remediation/rules/${encodeURIComponent(r.id)}`);
                              await load();
                            } catch (err) {
                              setError(err instanceof Error ? err.message : "unknown error");
                            }
                          })();
                        }}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
