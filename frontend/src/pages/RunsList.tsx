import type { ReactElement } from "react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useRuns } from "../hooks/useRuns";
import StatusBadge from "../components/StatusBadge";

type RunStatus = "queued" | "running" | "success" | "failed" | "cancelled";

interface RunRow {
  id: string;
  status: RunStatus;
  pipelineId: string;
  branch: string;
  commitSha: string;
  triggeredBy: string;
  startedAt: string | null;
  finishedAt: string | null;
}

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

function formatDurationMs(startedAt: string | null, finishedAt: string | null): string {
  if (!startedAt || !finishedAt) return "—";
  const start = Date.parse(startedAt);
  const end = Date.parse(finishedAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return "—";
  const seconds = Math.round((end - start) / 1000);
  if (seconds < 60) return `${String(seconds)}s`;
  const minutes = Math.round(seconds / 60);
  return `${String(minutes)}m`;
}

function parseRunsList(payload: unknown): { items: RunRow[]; total: number } | null {
  if (typeof payload !== "object" || payload === null) return null;
  const obj = payload as Record<string, unknown>;
  const itemsRaw = obj.items;
  const totalRaw = obj.total;
  const total = typeof totalRaw === "number" && Number.isFinite(totalRaw) ? totalRaw : 0;
  if (!Array.isArray(itemsRaw)) return null;

  const items: RunRow[] = [];
  for (const item of itemsRaw) {
    if (typeof item !== "object" || item === null) continue;
    const r = item as Record<string, unknown>;
    const id = asString(r.id || r._id);
    const status = asRunStatus(r.status);
    const pipelineId = asString(r.pipelineId);
    const branch = asString(r.branch);
    const commitSha = asString(r.commitSha);
    const triggeredBy = asString(r.triggeredBy);
    const startedAt = asString(r.startedAt);
    const finishedAt = asString(r.finishedAt);
    if (!id || !status || !pipelineId || !branch || !commitSha || !triggeredBy) continue;
    items.push({ id, status, pipelineId, branch, commitSha, triggeredBy, startedAt, finishedAt });
  }

  return { items, total };
}

/**
 * Lists recent runs with pagination; polls the API on an interval once endpoints are live.
 */
export default function RunsList(): ReactElement {
  const [page, setPage] = useState(1);
  const { state, refresh } = useRuns(page);

  useEffect(() => {
    const id = window.setInterval(() => {
      refresh();
    }, 10_000);
    return () => {
      window.clearInterval(id);
    };
  }, [refresh]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-latte-950">Runs</h2>
          <p className="text-sm text-latte-600">History of pipeline executions</p>
        </div>
        <button
          type="button"
          className="rounded-2xl border border-latte-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 px-3 py-1.5 text-sm font-medium text-latte-800 hover:bg-latte-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-latte-400"
          onClick={() => {
            refresh();
          }}
        >
          Refresh
        </button>
      </div>

      {state.status === "loading" || state.status === "idle" ? (
        <p className="text-sm text-latte-600">Loading runs…</p>
      ) : null}

      {state.status === "error" ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-medium">Could not load runs</p>
          <p className="text-amber-700">{state.message}</p>
          <p className="mt-2 text-xs text-amber-600">
            Ensure the API is running and{" "}
            <code className="rounded bg-black/5 px-1 py-0.5">GET /api/runs</code> is implemented.
          </p>
        </div>
      ) : null}

      {state.status === "ready" ? (
        <div className="overflow-hidden rounded-2xl border border-latte-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-latte-50">
              <tr className="text-left text-xs uppercase tracking-wider text-latte-600 font-medium">
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Pipeline</th>
                <th className="px-5 py-3">Branch</th>
                <th className="px-5 py-3">Commit</th>
                <th className="px-5 py-3">Triggered by</th>
                <th className="px-5 py-3">Started</th>
                <th className="px-5 py-3">Duration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white/60 backdrop-blur-md ring-1 ring-white/50">
              {(() => {
                const parsed = parseRunsList(state.data);
                if (parsed === null) {
                  return (
                    <tr>
                      <td className="px-5 py-6 text-latte-700" colSpan={7}>
                        <div className="flex flex-col gap-2">
                          <p>Unexpected API response shape.</p>
                          <pre className="max-h-48 overflow-auto rounded-2xl bg-latte-50 border border-latte-300 p-3 text-xs text-latte-800">
                            {JSON.stringify(state.data, null, 2)}
                          </pre>
                        </div>
                      </td>
                    </tr>
                  );
                }

                if (parsed.items.length === 0) {
                  return (
                    <tr>
                      <td className="px-5 py-12 text-center text-latte-600" colSpan={7}>
                        <div className="flex flex-col items-center gap-3">
                          <p className="text-lg font-medium text-latte-950">No runs yet</p>
                          <p className="max-w-md text-latte-600">
                            Add a repository to PipelineOS by configuring a GitHub Webhook in your
                            repository settings, then push a commit to trigger your first run.
                          </p>
                        </div>
                      </td>
                    </tr>
                  );
                }

                return parsed.items.map((run) => (
                  <tr key={run.id} className="hover:bg-latte-50/50 transition-colors">
                    <td className="px-5 py-4">
                      <StatusBadge status={run.status} />
                    </td>
                    <td className="px-5 py-4 font-medium">
                      <Link className="text-latte-700 hover:text-latte-800 hover:underline transition-colors" to={`/runs/${run.id}`}>
                        {run.pipelineId}
                      </Link>
                    </td>
                    <td className="px-5 py-4 font-mono text-xs text-latte-700">{run.branch}</td>
                    <td className="px-5 py-4 font-mono text-xs text-latte-700">
                      {run.commitSha.slice(0, 7)}
                    </td>
                    <td className="px-5 py-4 text-latte-700">{run.triggeredBy}</td>
                    <td className="px-5 py-4 text-latte-600 text-sm">
                      {run.startedAt ? new Date(run.startedAt).toLocaleString() : "—"}
                    </td>
                    <td className="px-5 py-4 text-latte-600 text-sm">
                      {formatDurationMs(run.startedAt, run.finishedAt)}
                    </td>
                  </tr>
                ));
              })()}
            </tbody>
          </table>
        </div>
      ) : null}

      <div className="flex items-center justify-between text-sm text-latte-600">
        <button
          type="button"
          className="rounded-2xl border border-latte-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 px-4 py-2 hover:bg-latte-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-latte-400 font-medium"
          disabled={page <= 1}
          onClick={() => {
            setPage((p) => Math.max(1, p - 1));
          }}
        >
          Previous
        </button>
        <span className="font-medium text-latte-800">Page {page}</span>
        <button
          type="button"
          className="rounded-2xl border border-latte-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 px-4 py-2 hover:bg-latte-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-latte-400 font-medium"
          onClick={() => {
            setPage((p) => p + 1);
          }}
        >
          Next
        </button>
      </div>
    </div>
  );
}
