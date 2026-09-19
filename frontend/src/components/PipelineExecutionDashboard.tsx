import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiGetJson } from "../api/client";
import StatusBadge from "./StatusBadge";

interface StageInfo {
  name: string;
  status: "pending" | "running" | "success" | "failed" | "skipped";
  durationLabel?: string;
}

interface RunSummary {
  id: string;
  pipelineId: string;
  branch: string;
  commitSha: string;
  triggeredBy: string;
  status: "queued" | "running" | "success" | "failed" | "cancelled";
  startedAt?: string | null;
  stages?: StageInfo[];
}

interface RunnerInfo {
  id: string;
  runnerId: string;
  hostname?: string;
  platform?: string;
  activeRuns?: number;
  maxConcurrentRuns?: number;
  lastHeartbeatAt?: string;
}

function stageStatusPill(status: StageInfo["status"]): { bg: string; text: string; icon: string } {
  switch (status) {
    case "running":
      return {
        bg: "bg-earth-50 border-earth-200 text-earth-800 ring-1 ring-earth-100 shadow-sm animate-pulse",
        text: "Running",
        icon: "⚡",
      };
    case "success":
      return {
        bg: "bg-emerald-50 border-emerald-200 text-emerald-700",
        text: "Success",
        icon: "✓",
      };
    case "failed":
      return {
        bg: "bg-rose-50 border-rose-200 text-rose-700",
        text: "Failed",
        icon: "✕",
      };
    case "skipped":
      return {
        bg: "bg-amber-50 border-amber-200 text-amber-700",
        text: "Skipped",
        icon: "⊘",
      };
    default:
      return {
        bg: "bg-earth-50 border-earth-300 text-earth-600",
        text: "Pending",
        icon: "⏳",
      };
  }
}

export const PipelineExecutionDashboard: React.FC = () => {
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [runners, setRunners] = useState<RunnerInfo[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [lastRefreshed, setLastRefreshed] = useState<Date>(new Date());

  const fetchData = async () => {
    try {
      const [runsRes, runnersRes] = await Promise.all([
        apiGetJson("/api/runs?limit=10").catch(() => ({ items: [] })),
        apiGetJson("/api/runners").catch(() => ({ runners: [] })),
      ]);

      const runsObj = (runsRes && typeof runsRes === "object" ? runsRes : {}) as {
        items?: RunSummary[];
        runs?: RunSummary[];
      };
      const rawRuns = runsObj.items || runsObj.runs || (Array.isArray(runsRes) ? runsRes : []);
      setRuns(rawRuns);

      const runnersObj = (runnersRes && typeof runnersRes === "object" ? runnersRes : {}) as {
        runners?: RunnerInfo[];
      };
      setRunners(runnersObj.runners || []);
      setLastRefreshed(new Date());
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchData();
    const interval = setInterval(() => {
      void fetchData();
    }, 3000);
    return () => { clearInterval(interval); };
  }, []);

  // Compute live active statistics
  const activeRuns = runs.filter((r) => r.status === "running" || r.status === "queued");
  const runningRuns = runs.filter((r) => r.status === "running");
  const queuedRuns = runs.filter((r) => r.status === "queued");

  // Count active stages currently running across all runs
  let activeStagesCount = 0;
  for (const r of runs) {
    if (r.stages) {
      activeStagesCount += r.stages.filter((s) => s.status === "running").length;
    }
  }

  // Calculate runner slot metrics
  const totalActiveSlots = runners.reduce((acc, r) => acc + (r.activeRuns ?? 0), 0);
  const totalMaxSlots = runners.reduce((acc, r) => acc + (r.maxConcurrentRuns ?? 1), 0);

  return (
    <div className="mb-8 rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-6 shadow-sm">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-earth-200 pb-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-earth-200 bg-earth-50 text-earth-700 shadow-sm">
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M13 10V3L4 14h7v7l9-11h-7z"
              />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-earth-950 tracking-wide">
                Pipeline Execution Dashboard
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-earth-200 bg-earth-50 px-2.5 py-0.5 text-[11px] font-medium text-earth-800">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-earth-400 opacity-75"></span>
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-earth-500"></span>
                </span>
                LIVE STREAM
              </span>
            </div>
            <p className="text-xs text-earth-600 mt-0.5">
              Real-time control plane monitoring active pipeline executions and runner slots
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs text-earth-600 font-mono font-medium">
          <span>Refreshed: {lastRefreshed.toLocaleTimeString()}</span>
          <button
            onClick={() => void fetchData()}
            className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 px-2.5 py-1.5 text-earth-800 hover:bg-earth-50 transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400"
          >
            ↻ Refresh
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Active Runs */}
        <div className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-earth-600">
            <span>Active Runs</span>
            <span className="text-earth-700">⚡</span>
          </div>
          <div className="mt-3 font-mono text-3xl font-bold text-earth-950">
            {activeRuns.length}{" "}
            <span className="text-xs font-normal text-earth-600 font-sans">
              ({runningRuns.length} running, {queuedRuns.length} queued)
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-earth-100">
            <div
              className="h-full bg-earth-500 transition-all duration-300 rounded-full"
              style={{
                width: `${Math.min((runningRuns.length / Math.max(runs.length, 1)) * 100, 100)}%`,
              }}
            />
          </div>
        </div>

        {/* Executing Stages */}
        <div className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-earth-600">
            <span>Executing Stages</span>
            <span className="text-emerald-600">⚙</span>
          </div>
          <div className="mt-3 font-mono text-3xl font-bold text-emerald-600">
            {activeStagesCount} <span className="text-xs font-normal text-earth-600 font-sans">active containers</span>
          </div>
          <div className="mt-3 text-[11px] text-earth-600 font-medium">
            Docker Engine API telemetry active
          </div>
        </div>

        {/* Runner Slot Load */}
        <div className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-earth-600">
            <span>Runner Slot Load</span>
            <span className="text-violet-600">🖥</span>
          </div>
          <div className="mt-3 font-mono text-3xl font-bold text-violet-600">
            {totalActiveSlots} / {Math.max(totalMaxSlots, 1)}{" "}
            <span className="text-xs font-normal text-earth-600 font-sans">slots in-use</span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-earth-100">
            <div
              className="h-full bg-violet-500 transition-all duration-300 rounded-full"
              style={{
                width: `${Math.min((totalActiveSlots / Math.max(totalMaxSlots, 1)) * 100, 100)}%`,
              }}
            />
          </div>
        </div>

        {/* Connected Worker Nodes */}
        <div className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-earth-600">
            <span>Runner Nodes</span>
            <span className="text-cyan-600">🌐</span>
          </div>
          <div className="mt-3 font-mono text-3xl font-bold text-cyan-600">
            {runners.length} <span className="text-xs font-normal text-earth-600 font-sans">online</span>
          </div>
          <div className="mt-3 text-[12px] font-medium text-earth-600">
            <Link to="/runners" className="text-cyan-600 hover:text-cyan-700 hover:underline">
              Manage runner agents →
            </Link>
          </div>
        </div>
      </div>

      {/* Active Executions List */}
      <div>
        <h3 className="mb-4 text-sm font-semibold tracking-wide text-earth-950 border-b border-earth-200 pb-2">
          Live Executions & Active Stage Progress
        </h3>

        {loading && runs.length === 0 ? (
          <div className="rounded-2xl border border-earth-300 bg-earth-50 p-6 text-center text-sm text-earth-600">
            Loading live execution state...
          </div>
        ) : activeRuns.length === 0 ? (
          <div className="rounded-2xl border border-earth-300 bg-earth-50 p-8 text-center">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-earth-200 text-earth-600 mb-3 shadow-sm border border-earth-400">
              ✓
            </div>
            <p className="text-base font-medium text-earth-950">No active runs executing right now</p>
            <p className="text-sm text-earth-600 mt-1 max-w-sm mx-auto">
              Trigger a build via git push, webhook, or replay an existing run to watch stages progress live.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {activeRuns.map((run) => (
              <div
                key={run.id}
                className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-5 shadow-sm transition-all hover:border-earth-400 hover:shadow-md"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                  <div className="flex items-center gap-4">
                    <StatusBadge status={run.status} />
                    <div>
                      <div className="font-semibold text-earth-950 text-base">
                        {run.pipelineId}
                      </div>
                      <div className="font-mono text-xs text-earth-700 mt-1">
                        <span className="text-earth-600 font-medium">branch:</span> {run.branch}{" "}
                        <span className="mx-1.5 text-slate-300">·</span>
                        <span className="text-earth-600 font-medium">commit:</span>{" "}
                        {run.commitSha ? run.commitSha.slice(0, 8) : "--"}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      to={`/runs/${run.id}/logs`}
                      className="rounded-2xl bg-earth-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-earth-800 transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400"
                    >
                      ⚡ View Live Logs
                    </Link>
                    <Link
                      to={`/runs/${run.id}`}
                      className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 px-3 py-1.5 text-xs font-medium text-earth-800 hover:bg-earth-50 transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400"
                    >
                      Run Details →
                    </Link>
                  </div>
                </div>

                {/* Stage Flow Pills */}
                {run.stages && run.stages.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-earth-200">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-earth-600 mr-2">
                      Stages:
                    </span>
                    {run.stages.map((st) => {
                      const pill = stageStatusPill(st.status);
                      return (
                        <div
                          key={st.name}
                          className={`flex items-center gap-1.5 rounded-2xl border px-2.5 py-1 text-xs font-mono transition-all ${pill.bg}`}
                        >
                          <span className="text-[10px]">{pill.icon}</span>
                          <span className="font-semibold">{st.name}</span>
                          {st.durationLabel && (
                            <span className="text-[10px] opacity-75">({st.durationLabel})</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="pt-3 border-t border-earth-200 text-xs text-earth-600 font-mono italic">
                    Stages initializing...
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
