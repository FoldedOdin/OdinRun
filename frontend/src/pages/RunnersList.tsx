import type { ReactElement } from "react";
import { useEffect, useState } from "react";
import { apiGetJson } from "../api/client";

interface RunnerRegistration {
  id?: string;
  _id?: string;
  runnerId: string;
  lastHeartbeatAt: string;
  status: "online" | "offline";
  version?: string;
  hostname?: string;
  platform?: string;
  isStale?: boolean;
  activeRuns?: number;
  maxConcurrentRuns?: number;
}

export default function RunnersList(): ReactElement {
  const [runners, setRunners] = useState<RunnerRegistration[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function fetchRunners() {
      try {
        const res = await apiGetJson("/api/runners");
        if (!active) return;
        const data = res as { runners: RunnerRegistration[] };
        setRunners(data.runners);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "failed to fetch runners");
      }
    }

    void fetchRunners();
    const interval = setInterval(() => {
      void fetchRunners();
    }, 5000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-earth-950">Runners</h2>
        <p className="text-sm text-earth-600 mt-1">Manage active pipeline execution environments.</p>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <p>{error}</p>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 shadow-sm">
        <table className="min-w-full text-left text-sm text-earth-800">
          <thead className="bg-earth-50 text-xs font-semibold uppercase text-earth-600 border-b border-earth-300">
            <tr>
              <th className="px-5 py-4">Runner ID</th>
              <th className="px-5 py-4">Status</th>
              <th className="px-5 py-4">Load</th>
              <th className="px-5 py-4">Last Heartbeat</th>
              <th className="px-5 py-4">Version</th>
              <th className="px-5 py-4">Host</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {runners.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-8 text-center text-earth-600 bg-earth-50/50">
                  No runners registered. Start a runner to see it here.
                </td>
              </tr>
            ) : (
              runners.map((r) => {
                const heartbeat = new Date(r.lastHeartbeatAt);

                // If the server marked it as stale, treat it as offline in the UI regardless of DB status.
                const displayStatus = r.isStale ? "offline" : r.status;

                return (
                  <tr key={r.id || r._id} className="hover:bg-earth-50/50 transition-colors">
                    <td className="px-5 py-4 font-semibold text-earth-950">{r.runnerId}</td>
                    <td className="px-5 py-4">
                      {displayStatus === "online" ? (
                        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 border border-emerald-200">
                          <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                          Online
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-earth-100 px-2.5 py-1 text-xs font-medium text-earth-700 border border-earth-300">
                          <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-slate-400"></span>
                          Offline
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      {r.maxConcurrentRuns ? (
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-16 overflow-hidden rounded-full bg-earth-100">
                            <div
                              className="h-full bg-earth-500 rounded-full"
                              style={{
                                width: `${String(Math.min(100, Math.max(0, ((r.activeRuns ?? 0) / r.maxConcurrentRuns) * 100)))}%`,
                              }}
                            />
                          </div>
                          <span className="text-xs font-medium text-earth-600 font-mono">
                            {r.activeRuns ?? 0}/{r.maxConcurrentRuns}
                          </span>
                        </div>
                      ) : (
                        <span className="text-earth-500">—</span>
                      )}
                    </td>
                    <td className="px-5 py-4 text-earth-700 text-xs font-medium">{heartbeat.toLocaleString()}</td>
                    <td className="px-5 py-4 text-earth-700 font-mono text-xs font-medium">{r.version ?? "—"}</td>
                    <td className="px-5 py-4 text-earth-700 font-medium">
                      {r.hostname ? (
                        <span className="flex items-center gap-1">
                          {r.hostname}
                          {r.platform && <span className="text-xs text-earth-500">({r.platform})</span>}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
