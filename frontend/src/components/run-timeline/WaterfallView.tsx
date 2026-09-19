import React, { useMemo, useState } from "react";
import StatusBadge from "../StatusBadge";
import { TimelineStage, StageStatus } from "./types";

const barStyles: Record<StageStatus, { bar: string; ring: string }> = {
  pending: {
    bar: "bg-earth-100 border-earth-300 text-earth-600",
    ring: "ring-slate-200/50",
  },
  running: {
    bar: "bg-gradient-to-r from-earth-500 to-earth-400 border-earth-500 text-white shadow-sm animate-pulse",
    ring: "ring-earth-400/50",
  },
  success: {
    bar: "bg-gradient-to-r from-emerald-500 to-teal-400 border-emerald-500 text-white shadow-sm",
    ring: "ring-emerald-400/50",
  },
  failed: {
    bar: "bg-gradient-to-r from-rose-500 to-red-400 border-rose-500 text-white shadow-sm",
    ring: "ring-rose-400/50",
  },
  skipped: {
    bar: "bg-amber-100 border-amber-200 text-amber-700",
    ring: "ring-amber-200/50",
  },
};

function mapStageStatus(
  status: StageStatus,
): "queued" | "running" | "success" | "failed" | "cancelled" {
  if (status === "pending") return "queued";
  if (status === "skipped") return "cancelled";
  return status;
}

function formatSecondsLabel(sec: number): string {
  if (sec < 60) return `${Math.round(sec)}s`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
}

export default function WaterfallView({ stages }: { stages: TimelineStage[] }): React.ReactElement | null {
  const [hoveredStage, setHoveredStage] = useState<string | null>(null);

  const waterfallData = useMemo(() => {
    if (stages.length === 0) return { totalDurationSec: 0, items: [] };

    const hasTimestamps = stages.some(
      (s) => s.startedAt && !isNaN(Date.parse(s.startedAt)),
    );

    if (hasTimestamps) {
      let minStart = Infinity;
      let maxEnd = -Infinity;

      const parsedItems = stages.map((s) => {
        const start = s.startedAt ? Date.parse(s.startedAt) : Date.now();
        const dur = s.durationMs ?? 5000;
        const end = s.finishedAt ? Date.parse(s.finishedAt) : start + dur;

        if (start < minStart) minStart = start;
        if (end > maxEnd) maxEnd = end;

        return { stage: s, startMs: start, endMs: end, durMs: Math.max(dur, 1000) };
      });

      const totalWindowMs = Math.max(maxEnd - minStart, 2000);

      const items = parsedItems.map((item) => {
        const startOffsetPct = Math.max(0, ((item.startMs - minStart) / totalWindowMs) * 100);
        const widthPct = Math.min(100 - startOffsetPct, Math.max(4, (item.durMs / totalWindowMs) * 100));
        const startSec = (item.startMs - minStart) / 1000;
        const durSec = item.durMs / 1000;

        return {
          ...item.stage,
          startOffsetPct,
          widthPct,
          startSec,
          durSec,
        };
      });

      return { totalDurationSec: totalWindowMs / 1000, items };
    }

    let accumulatedSec = 0;
    const items = stages.map((s) => {
      let durSec = 10;
      if (s.durationLabel.endsWith("m")) {
        durSec = (parseInt(s.durationLabel, 10) || 1) * 60;
      } else if (s.durationLabel.endsWith("s")) {
        durSec = parseInt(s.durationLabel, 10) || 5;
      }

      const startSec = accumulatedSec;
      accumulatedSec += durSec;

      return {
        ...s,
        startSec,
        durSec,
        startOffsetPct: 0,
        widthPct: 0,
      };
    });

    const totalDurationSec = Math.max(accumulatedSec, 10);

    const calculatedItems = items.map((item) => ({
      ...item,
      startOffsetPct: (item.startSec / totalDurationSec) * 100,
      widthPct: Math.max(4, (item.durSec / totalDurationSec) * 100),
    }));

    return { totalDurationSec, items: calculatedItems };
  }, [stages]);

  if (stages.length === 0) return null;

  const timeTicks = [0, 0.25, 0.5, 0.75, 1.0].map((t) => ({
    pct: t * 100,
    label: formatSecondsLabel(t * waterfallData.totalDurationSec),
  }));

  return (
    <div className="space-y-3 pb-2 pt-2">
      <div className="relative mb-2 ml-[190px] flex h-6 items-center border-b border-earth-300 text-[10px] font-mono text-earth-500">
        {timeTicks.map((tick, idx) => (
          <div
            key={idx}
            className="absolute -translate-x-1/2"
            style={{ left: `${tick.pct}%` }}
          >
            <span>{tick.label}</span>
          </div>
        ))}
      </div>

      <div className="space-y-2">
        {waterfallData.items.map((item) => {
          const isHovered = hoveredStage === item.name;
          const style = barStyles[item.status];

          return (
            <div
              key={item.name}
              className="group relative flex items-center gap-4 rounded-2xl p-1.5 transition-all hover:bg-earth-50"
              onMouseEnter={() => { setHoveredStage(item.name); }}
              onMouseLeave={() => { setHoveredStage(null); }}
            >
              <div className="flex w-44 items-center justify-between gap-2 pr-2">
                <span className="truncate font-mono text-xs font-medium text-earth-800">
                  {item.name}
                </span>
                <StatusBadge status={mapStageStatus(item.status)} />
              </div>

              <div className="relative flex-1 h-7 rounded-2xl bg-earth-50 border border-earth-300 overflow-hidden shadow-inner">
                {timeTicks.map((tick, idx) => (
                  <div
                    key={idx}
                    className="absolute top-0 bottom-0 border-r border-earth-300/50 pointer-events-none"
                    style={{ left: `${tick.pct}%` }}
                  />
                ))}

                <div
                  className={`absolute top-1 bottom-1 rounded-2xl border flex items-center justify-between px-2 text-[10px] font-mono font-medium transition-all duration-200 ${style.bar} ${
                    isHovered ? "ring-2 ring-offset-1 " + style.ring : ""
                  }`}
                  style={{
                    left: `${item.startOffsetPct}%`,
                    width: `${item.widthPct}%`,
                  }}
                >
                  <span className="truncate">{item.durationLabel}</span>
                  {item.status === "running" && (
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white/60 backdrop-blur-md ring-1 ring-white/50 opacity-75"></span>
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-white/60 backdrop-blur-md ring-1 ring-white/50"></span>
                    </span>
                  )}
                </div>
              </div>

              {isHovered && (
                <div className="absolute right-4 top-0 z-30 -translate-y-full rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 px-3 py-2 text-xs shadow-lg">
                  <div className="font-semibold text-earth-950">{item.name}</div>
                  <div className="mt-1 space-y-0.5 text-[11px] font-mono text-earth-600">
                    <div>Start Offset: +{formatSecondsLabel(item.startSec)}</div>
                    <div>Duration: {item.durationLabel} ({item.durSec.toFixed(1)}s)</div>
                    <div>Status: <span className="capitalize text-earth-800">{item.status}</span></div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
