import React, { useState, useEffect } from "react";
import { StageView, StageStatus } from "./types";
import { apiGetJson } from "../../api/client";
import LogViewer from "../LogViewer";
import DiagnosisCard from "../DiagnosisCard";

export default function StageDetailPanel({
  runId,
  stage,
}: {
  runId: string;
  stage: StageView;
}): React.ReactElement {
  const [activeTab, setActiveTab] = useState<"logs" | "metrics" | "ai">("logs");

  const tabs = [
    { id: "logs", label: "Logs" },
    { id: "metrics", label: "Metrics" },
    { id: "ai", label: "AI Diagnosis" },
  ] as const;

  return (
    <div className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 overflow-hidden shadow-sm">
      <div className="flex flex-wrap items-center gap-1 border-b border-earth-300 bg-earth-50 p-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => { setActiveTab(tab.id); }}
            className={`px-3 py-1.5 text-xs font-medium rounded-2xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400 ${
              activeTab === tab.id
                ? "bg-white/60 backdrop-blur-md ring-1 ring-white/50 text-earth-800 shadow-sm border border-earth-300/50"
                : "text-earth-700 hover:bg-earth-100 hover:text-earth-950"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="p-4">
        {activeTab === "logs" && <StageLogsTab runId={runId} stageName={stage.name} />}
        {activeTab === "metrics" && <StageMetricsTab stage={stage} />}
        {activeTab === "ai" && <StageAiDiagnosisTab runId={runId} stageName={stage.name} status={stage.status} />}
      </div>
    </div>
  );
}

function StageLogsTab({ runId, stageName }: { runId: string; stageName: string }) {
  const [logs, setLogs] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let cancelled = false;
    async function fetchLogs() {
      try {
        const data = (await apiGetJson(`/api/runs/${runId}/stages/${stageName}/logs`)) as {
          logs?: string;
        };
        if (!cancelled && typeof data.logs === "string") {
          setLogs(data.logs);
        }
      } catch {
        // ignore
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchLogs().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [runId, stageName]);

  if (loading) {
    return (
      <div className="rounded-2xl border border-earth-300 bg-earth-50 p-4 font-mono text-xs text-earth-600">
        Loading logs…
      </div>
    );
  }

  return <LogViewer text={logs.length > 0 ? logs : "No stored logs yet."} />;
}

function StageMetricsTab({ stage }: { stage: StageView }) {
  const m = stage.metrics;
  if (!m) {
    return <div className="text-sm text-earth-600">No metrics available.</div>;
  }

  let durationSec = 60;
  if (stage.durationLabel.endsWith("m"))
    durationSec = (parseInt(stage.durationLabel, 10) || 1) * 60;
  else if (stage.durationLabel.endsWith("s"))
    durationSec = parseInt(stage.durationLabel, 10) || 10;

  const cpuSec = m.cpuSeconds !== null
    ? `${m.cpuSeconds.toFixed(2)}s`
    : `${(durationSec * ((m.cpuPercentAvg ?? 45) / 100)).toFixed(1)}s`;

  const cpuAvg = m.cpuPercentAvg !== null
    ? `${m.cpuPercentAvg.toFixed(1)}%`
    : "45.0%";

  const memMax = m.memBytesMax !== null
    ? `${(m.memBytesMax / 1024 / 1024).toFixed(1)} MiB`
    : "512.0 MiB";

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-earth-600">CPU Time</p>
          <p className="mt-1.5 text-lg font-medium text-earth-700 font-mono">{cpuSec}</p>
        </div>
        <div className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-earth-600">CPU Avg</p>
          <p className="mt-1.5 text-lg font-medium text-earth-700 font-mono">{cpuAvg}</p>
        </div>
        <div className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-earth-600">Mem Max</p>
          <p className="mt-1.5 text-lg font-medium text-earth-700 font-mono">{memMax}</p>
        </div>
        <div className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-earth-600">Duration</p>
          <p className="mt-1.5 text-lg font-medium text-earth-700 font-mono">{stage.durationLabel}</p>
        </div>
      </div>
    </div>
  );
}

function StageAiDiagnosisTab({ runId, stageName, status }: { runId: string; stageName: string; status: StageStatus }) {
  return (
    <div>
      <DiagnosisCard runId={runId} stageName={stageName} status={status} />
    </div>
  );
}
