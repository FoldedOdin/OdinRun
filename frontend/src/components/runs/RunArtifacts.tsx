import React, { useState, useEffect } from "react";
import { apiGetJson } from "../../api/client";
import { Download, Package } from "lucide-react";

export function RunArtifacts({ runId }: { runId: string }): React.ReactElement | null {
  const [artifacts, setArtifacts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function fetchArtifacts() {
      try {
        const data = await apiGetJson(`/api/runs/${runId}/artifacts`) as any[];
        if (!cancelled && Array.isArray(data)) {
          setArtifacts(data);
        }
      } catch {
        // ignore
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchArtifacts().catch(() => undefined);
    return () => { cancelled = true; };
  }, [runId]);

  if (loading) return null;
  if (artifacts.length === 0) return null;

  return (
    <section className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-5 shadow-sm">
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-earth-200 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-earth-50 text-earth-700">
            <Package className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-earth-950 tracking-tight">Artifacts</h3>
            <p className="text-xs text-earth-600">
              Files generated during the pipeline execution
            </p>
          </div>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm text-earth-700">
          <thead className="bg-earth-50 text-xs uppercase text-earth-600">
            <tr>
              <th className="px-4 py-3 font-medium rounded-tl-lg">Name</th>
              <th className="px-4 py-3 font-medium">Stage</th>
              <th className="px-4 py-3 font-medium">Size</th>
              <th className="px-4 py-3 font-medium text-right rounded-tr-lg">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {artifacts.map((a) => (
              <tr key={a.id} className="hover:bg-earth-50/50">
                <td className="whitespace-nowrap px-4 py-3 font-medium text-earth-950">
                  {a.name}
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <span className="inline-flex items-center rounded-2xl bg-earth-100 px-2 py-1 text-xs font-medium text-earth-700">
                    {a.stageName}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-earth-600">
                  {(a.sizeBytes / 1024).toFixed(1)} KB
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  <a
                    href={`/api/artifacts/${a.id}/download`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 px-3 py-1.5 text-xs font-medium text-earth-800 shadow-sm hover:bg-earth-50 hover:text-earth-950 focus:outline-none focus:ring-2 focus:ring-earth-500 focus:ring-offset-2 transition-all"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
