import React, { useMemo, useState } from "react";
import type { StageMetricsSample } from "../hooks/useLogStream";
import { MetricsChart } from "./MetricsChart";

export interface TelemetryDashboardProps {
  metricsSamples: StageMetricsSample[];
  stageNames: string[];
  isRunning: boolean;
  fallbackMetrics?: {
    stageName: string;
    cpuPercentAvg?: number | null;
    cpuPercentMax?: number | null;
    memBytesMax?: number | null;
  }[];
}

export const TelemetryDashboard: React.FC<TelemetryDashboardProps> = ({
  metricsSamples,
  stageNames,
  isRunning,
  fallbackMetrics = [],
}) => {
  const [selectedStage, setSelectedStage] = useState<string>("all");

  // Filter samples by selected stage
  const filteredSamples = useMemo(() => {
    if (selectedStage === "all") return metricsSamples;
    return metricsSamples.filter((s) => s.stageName === selectedStage);
  }, [metricsSamples, selectedStage]);

  // Compute dataset for CPU Chart
  const cpuData = useMemo(() => {
    if (filteredSamples.length > 0) {
      return filteredSamples.map((s) => ({
        timestamp: s.timestamp,
        value: s.cpuPercent,
        label: s.stageName,
      }));
    }

    // If no live samples yet but we have fallback metrics for completed runs
    if (!isRunning && fallbackMetrics.length > 0) {
      const relevant =
        selectedStage === "all"
          ? fallbackMetrics
          : fallbackMetrics.filter((m) => m.stageName === selectedStage);

      return relevant.map((m, idx) => ({
        timestamp: new Date(Date.now() - (relevant.length - idx) * 10000).toISOString(),
        value: m.cpuPercentAvg ?? 0,
        label: m.stageName,
      }));
    }

    return [];
  }, [filteredSamples, isRunning, fallbackMetrics, selectedStage]);

  // Compute dataset for Memory Chart (converted to MiB)
  const memoryData = useMemo(() => {
    if (filteredSamples.length > 0) {
      return filteredSamples.map((s) => ({
        timestamp: s.timestamp,
        value: s.memoryBytes / (1024 * 1024), // MiB
        label: s.stageName,
      }));
    }

    if (!isRunning && fallbackMetrics.length > 0) {
      const relevant =
        selectedStage === "all"
          ? fallbackMetrics
          : fallbackMetrics.filter((m) => m.stageName === selectedStage);

      return relevant.map((m, idx) => ({
        timestamp: new Date(Date.now() - (relevant.length - idx) * 10000).toISOString(),
        value: (m.memBytesMax ?? 0) / (1024 * 1024),
        label: m.stageName,
      }));
    }

    return [];
  }, [filteredSamples, isRunning, fallbackMetrics, selectedStage]);

  // Summary Metrics calculations
  const latestSample = filteredSamples.length > 0 ? filteredSamples[filteredSamples.length - 1] : null;
  
  const currentCpu = latestSample ? latestSample.cpuPercent : null;
  const currentMemMiB = latestSample ? latestSample.memoryBytes / (1024 * 1024) : null;
  
  const maxCpu = useMemo(() => {
    if (filteredSamples.length === 0) return null;
    return Math.max(...filteredSamples.map((s) => s.cpuPercent));
  }, [filteredSamples]);

  const maxMemMiB = useMemo(() => {
    if (filteredSamples.length === 0) return null;
    return Math.max(...filteredSamples.map((s) => s.memoryBytes)) / (1024 * 1024);
  }, [filteredSamples]);

  const avgCpu = useMemo(() => {
    if (filteredSamples.length === 0) return null;
    const sum = filteredSamples.reduce((acc, s) => acc + s.cpuPercent, 0);
    return sum / filteredSamples.length;
  }, [filteredSamples]);

  return (
    <div className="mb-6 rounded-2xl border border-slate-800 bg-slate-950/60 p-5 shadow-2xl backdrop-blur-xl">
      {/* Header & Stage Selector */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-2xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
              />
            </svg>
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-100">Metrics Telemetry Dashboard</h3>
            <p className="text-xs text-latte-500">
              Live CPU & Memory utilization streamed from Docker Engine API
            </p>
          </div>
        </div>

        {/* Stage Filter Pills */}
        <div className="flex items-center gap-1.5 rounded-2xl border border-slate-800 bg-slate-900/90 p-1">
          <button
            onClick={() => { setSelectedStage("all"); }}
            className={`rounded-2xl px-2.5 py-1 text-xs font-medium transition-all ${
              selectedStage === "all"
                ? "bg-cyan-500 text-slate-950 shadow-md font-semibold"
                : "text-latte-500 hover:text-slate-200"
            }`}
          >
            All Stages ({stageNames.length})
          </button>
          {stageNames.map((name) => (
            <button
              key={name}
              onClick={() => { setSelectedStage(name); }}
              className={`rounded-2xl px-2.5 py-1 text-xs font-medium transition-all ${
                selectedStage === name
                  ? "bg-cyan-500 text-slate-950 shadow-md font-semibold"
                  : "text-latte-500 hover:text-slate-200"
              }`}
            >
              {name}
            </button>
          ))}
        </div>
      </div>

      {/* Metric Cards Summary Grid */}
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Current CPU */}
        <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-3.5 shadow-sm">
          <div className="text-[11px] font-medium uppercase tracking-wider text-latte-500">
            CPU Utilization
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-cyan-400">
            {currentCpu !== null ? `${currentCpu.toFixed(1)}%` : maxCpu !== null ? `${maxCpu.toFixed(1)}% (max)` : "--"}
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-cyan-400 transition-all duration-300"
              style={{ width: `${Math.min(currentCpu ?? maxCpu ?? 0, 100)}%` }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[10px] text-latte-600">
            <span>Avg: {avgCpu !== null ? `${avgCpu.toFixed(1)}%` : "--"}</span>
            <span>Max: {maxCpu !== null ? `${maxCpu.toFixed(1)}%` : "--"}</span>
          </div>
        </div>

        {/* Memory Usage */}
        <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-3.5 shadow-sm">
          <div className="text-[11px] font-medium uppercase tracking-wider text-latte-500">
            Memory Usage
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-violet-400">
            {currentMemMiB !== null
              ? `${currentMemMiB.toFixed(1)} MiB`
              : maxMemMiB !== null
              ? `${maxMemMiB.toFixed(1)} MiB`
              : "--"}
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-violet-400 transition-all duration-300"
              style={{
                width: `${Math.min(((currentMemMiB ?? maxMemMiB ?? 0) / 1024) * 100, 100)}%`,
              }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[10px] text-latte-600">
            <span>Peak: {maxMemMiB !== null ? `${maxMemMiB.toFixed(1)} MiB` : "--"}</span>
            <span>Limit: {latestSample?.memoryLimitBytes ? `${(latestSample.memoryLimitBytes / (1024 * 1024 * 1024)).toFixed(1)} GB` : "2.0 GB"}</span>
          </div>
        </div>

        {/* Total Samples Collected */}
        <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-3.5 shadow-sm">
          <div className="text-[11px] font-medium uppercase tracking-wider text-latte-500">
            Docker Telemetry Samples
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-emerald-400">
            {filteredSamples.length} <span className="text-xs font-normal text-latte-600">frames</span>
          </div>
          <div className="mt-3 text-[10px] text-latte-500">
            Polling frequency: <span className="font-mono text-slate-300">1.0s</span> (batch 2s)
          </div>
        </div>

        {/* Stream Status */}
        <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-3.5 shadow-sm">
          <div className="text-[11px] font-medium uppercase tracking-wider text-latte-500">
            Telemetry Stream Status
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                isRunning ? "bg-emerald-400 animate-ping" : "bg-latte-500"
              }`}
            />
            <span className="font-mono text-sm font-semibold text-slate-200">
              {isRunning ? "Streaming" : "Finished"}
            </span>
          </div>
          <div className="mt-3 text-[10px] text-latte-600">
            Source: <span className="font-mono text-latte-500">Docker Engine API</span>
          </div>
        </div>
      </div>

      {/* Dual Charts Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <MetricsChart
          data={cpuData}
          title="CPU Utilization over Time"
          unit="%"
          strokeColor="#06b6d4"
          fillGradientId="cpuFillGradient"
          gradientFrom="rgba(6, 182, 212, 0.35)"
          gradientTo="rgba(6, 182, 212, 0.0)"
          maxValue={100}
          height={190}
          live={isRunning}
        />
        <MetricsChart
          data={memoryData}
          title="Memory Consumption over Time"
          unit="MiB"
          strokeColor="#8b5cf6"
          fillGradientId="memFillGradient"
          gradientFrom="rgba(139, 92, 246, 0.35)"
          gradientTo="rgba(139, 92, 246, 0.0)"
          height={190}
          live={isRunning}
        />
      </div>
    </div>
  );
};
