import type { ReactElement } from "react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiGetJson, apiPostJson } from "../api/client";
import StatusBadge from "../components/StatusBadge";
import { TelemetryDashboard } from "../components/TelemetryDashboard";
import { useLogStream } from "../hooks/useLogStream";
import RunTimeline from "../components/run-timeline/RunTimeline";
import { RunView, RunStatus, StageStatus, StageView } from "../components/run-timeline/types";
import { RunArtifacts } from "../components/runs/RunArtifacts";



function asString(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function asRunStatus(value: unknown): RunStatus | null {
  return value === "queued" ||
    value === "running" ||
    value === "success" ||
    value === "failed" ||
    value === "cancelled"
    ? value
    : null;
}

function asStageStatus(value: unknown): StageStatus | null {
  return value === "pending" ||
    value === "running" ||
    value === "success" ||
    value === "failed" ||
    value === "skipped"
    ? value
    : null;
}

function formatMs(ms: unknown): string {
  if (typeof ms !== "number" || ms <= 0) {
    return "0s";
  }
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) {
    return `${String(seconds)}s`;
  }
  const minutes = Math.floor(seconds / 60);
  const remSec = seconds % 60;
  if (remSec > 0) {
    return `${String(minutes)}m ${String(remSec)}s`;
  }
  return `${String(minutes)}m`;
}

function parseRun(payload: unknown): RunView | null {
  if (typeof payload !== "object" || payload === null) return null;
  const obj = payload as Record<string, unknown>;
  const id = asString(obj.id || obj._id);
  const pipelineId = asString(obj.pipelineId);
  const branch = asString(obj.branch);
  const commitSha = asString(obj.commitSha);
  const triggeredBy = asString(obj.triggeredBy);
  const status = asRunStatus(obj.status);
  const claimedBy = asString(obj.claimedBy);
  const stagesRaw = obj.stages;
  if (!id || !pipelineId || !branch || !commitSha || !triggeredBy || !status) return null;

  const stages: StageView[] = [];
  if (Array.isArray(stagesRaw)) {
    for (const s of stagesRaw) {
      if (typeof s !== "object" || s === null) continue;
      const st = s as Record<string, unknown>;
      const name = asString(st.name);
      const stageStatus = asStageStatus(st.status);
      const image = asString(st.image);
      const logs = typeof st.logs === "string" ? st.logs : "";
      const durationLabel = formatMs(st.durationMs);
      const startedAt = asString(st.startedAt);
      const finishedAt = asString(st.finishedAt);
      const durationMs = typeof st.durationMs === "number" ? st.durationMs : null;
      const metricsRaw =
        typeof st.metrics === "object" && st.metrics !== null
          ? (st.metrics as Record<string, unknown>)
          : null;
      const metrics =
        metricsRaw === null
          ? null
          : {
              cpuSeconds: typeof metricsRaw.cpuSeconds === "number" ? metricsRaw.cpuSeconds : null,
              cpuPercentAvg:
                typeof metricsRaw.cpuPercentAvg === "number" ? metricsRaw.cpuPercentAvg : null,
              cpuPercentMax:
                typeof metricsRaw.cpuPercentMax === "number" ? metricsRaw.cpuPercentMax : null,
              memBytesMax:
                typeof metricsRaw.memBytesMax === "number" ? metricsRaw.memBytesMax : null,
              costUsdEstimated:
                typeof metricsRaw.costUsdEstimated === "number"
                  ? metricsRaw.costUsdEstimated
                  : null,
            };
      if (!name || !stageStatus || !image) continue;
      stages.push({
        name,
        status: stageStatus,
        image,
        durationLabel,
        startedAt,
        finishedAt,
        durationMs,
        logs,
        metrics,
      });
    }
  }

  return { id, pipelineId, branch, commitSha, triggeredBy, status, claimedBy, stages };
}

/**
 * Shows run metadata, per-stage cards, and stored logs once the run API is available.
 */
export default function RunDetail(): ReactElement {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { metricsHistory } = useLogStream(id);
  const [payload, setPayload] = useState<unknown>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);
  const [replayStatus, setReplayStatus] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (id === undefined) {
      return;
    }
    let cancelled = false;

    const loadRun = async (): Promise<void> => {
      try {
        const data = await apiGetJson(`/api/runs/${id}`);
        if (cancelled) {
          return;
        }
        setPayload(data);
        setError(undefined);
      } catch (err) {
        if (cancelled) {
          return;
        }
        setError(err instanceof Error ? err.message : "unknown error");
      }
    };

    loadRun().catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-pos-blue-950">Run detail</h2>
          <p className="text-sm text-pos-blue-600">Run id: {id ?? "unknown"}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="rounded-2xl bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            disabled={id === undefined || replayStatus === "Queueing replay…"}
            onClick={() => {
              if (id === undefined) return;
              setReplayStatus("Queueing replay…");
              void (async () => {
                try {
                  const raw = await apiPostJson(`/api/runs/${id}/replay`, {
                    triggeredBy: "dashboard",
                  });
                  const nextId =
                    typeof raw === "object" && raw !== null
                      ? asString((raw as Record<string, unknown>).id || (raw as Record<string, unknown>)._id)
                      : null;
                  if (nextId === null) {
                    setReplayStatus("Replay queued, but the response did not include a run id.");
                    return;
                  }
                  navigate(`/runs/${nextId}`);
                } catch (err) {
                  setReplayStatus(err instanceof Error ? err.message : "Replay failed");
                }
              })();
            }}
          >
            Replay
          </button>
          <Link
            className="rounded-2xl bg-pos-blue-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-pos-blue-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pos-blue-400"
            to={`/runs/${id ?? ""}/logs`}
          >
            View live logs
          </Link>
          <Link
            className="rounded-2xl border border-pos-blue-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 px-3 py-1.5 text-sm font-medium text-pos-blue-800 hover:bg-pos-blue-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pos-blue-400"
            to="/runs"
          >
            Back
          </Link>
        </div>
      </div>

      {error !== undefined ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-medium">Could not load run</p>
          <p className="text-amber-700">{error}</p>
        </div>
      ) : null}

      {replayStatus !== undefined ? (
        <div className="rounded-2xl border border-pos-blue-300 bg-pos-blue-50 p-3 text-sm text-pos-blue-800">
          {replayStatus}
        </div>
      ) : null}

      {payload !== undefined
        ? (() => {
            const run = parseRun(payload);
            if (run === null) {
              return (
                <pre className="max-h-64 overflow-auto rounded-2xl border border-pos-blue-300 bg-pos-blue-50 p-4 text-xs text-pos-blue-800">
                  {JSON.stringify(payload, null, 2)}
                </pre>
              );
            }

            return (
              <div className="space-y-6">
                <div className="rounded-2xl border border-pos-blue-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 shadow-sm p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-pos-blue-200 pb-5 mb-5">
                    <div className="space-y-1.5">
                      <p className="text-sm text-pos-blue-700">
                        <span className="text-pos-blue-600 font-medium">Pipeline:</span>{" "}
                        <span className="font-semibold text-pos-blue-950">{run.pipelineId}</span>
                      </p>
                      <p className="text-sm text-pos-blue-700">
                        <span className="text-pos-blue-600 font-medium">Branch:</span>{" "}
                        <span className="font-mono text-pos-blue-950">{run.branch}</span>
                        <span className="mx-2 text-slate-300">·</span>
                        <span className="text-pos-blue-600 font-medium">Commit:</span>{" "}
                        <span className="font-mono text-pos-blue-950">{run.commitSha.slice(0, 12)}</span>
                      </p>
                      <p className="text-sm text-pos-blue-700">
                        <span className="text-pos-blue-600 font-medium">Triggered by:</span> {run.triggeredBy}
                      </p>
                    </div>
                    <StatusBadge status={run.status} />
                  </div>
                  
                  {/* Run Overview Summary */}
                  <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-6 text-sm">
                    <div>
                      <p className="text-pos-blue-600 font-medium mb-1">Duration</p>
                      <p className="font-mono text-pos-blue-950 font-medium">
                        {(() => {
                          let totalMs = 0;
                          run.stages.forEach(s => totalMs += s.durationMs ?? 0);
                          return formatMs(totalMs);
                        })()}
                      </p>
                    </div>
                    <div>
                      <p className="text-pos-blue-600 font-medium mb-1">Stages</p>
                      <p className="font-mono text-pos-blue-950 font-medium">{run.stages.length}</p>
                    </div>
                    <div>
                      <p className="text-pos-blue-600 font-medium mb-1">Retries</p>
                      <p className="font-mono text-pos-blue-950 font-medium">0</p>
                    </div>
                    <div>
                      <p className="text-pos-blue-600 font-medium mb-1">Remediations</p>
                      <p className="font-mono text-pos-blue-950 font-medium">0</p>
                    </div>
                    <div>
                      <p className="text-pos-blue-600 font-medium mb-1">AI Diagnoses</p>
                      <p className="font-mono text-pos-blue-950 font-medium">
                        {run.stages.filter(s => s.status === "failed").length}
                      </p>
                    </div>
                    <div>
                      <p className="text-pos-blue-600 font-medium mb-1">Runner</p>
                      <p className="font-mono text-pos-blue-950 font-medium">{run.claimedBy || "—"}</p>
                    </div>
                  </div>
                </div>

                <TelemetryDashboard
                  metricsSamples={metricsHistory}
                  stageNames={run.stages.map((s) => s.name)}
                  isRunning={run.status === "running" || run.status === "queued"}
                  fallbackMetrics={run.stages.map((s) => ({
                    stageName: s.name,
                    cpuPercentAvg: s.metrics?.cpuPercentAvg,
                    cpuPercentMax: s.metrics?.cpuPercentMax,
                    memBytesMax: s.metrics?.memBytesMax,
                  }))}
                />

                <RunArtifacts runId={run.id} />
                <RunTimeline run={run} />
              </div>
            );
          })()
        : null}
    </div>
  );
}
