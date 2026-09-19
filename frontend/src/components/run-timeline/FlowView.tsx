import React from "react";
import StatusBadge from "../StatusBadge";
import { TimelineStage, StageStatus } from "./types";

const nodeStyles: Record<StageStatus, string> = {
  pending: "border-earth-300 bg-earth-50 text-earth-600",
  running: "border-earth-300 bg-earth-50 text-earth-800",
  success: "border-emerald-200 bg-emerald-50 text-emerald-700",
  failed: "border-rose-200 bg-rose-50 text-rose-700",
  skipped: "border-amber-200 bg-amber-50 text-amber-700",
};

function mapStageStatus(
  status: StageStatus,
): "queued" | "running" | "success" | "failed" | "cancelled" {
  if (status === "pending") return "queued";
  if (status === "skipped") return "cancelled";
  return status;
}

export default function FlowView({ stages }: { stages: TimelineStage[] }): React.ReactElement | null {
  if (stages.length === 0) return null;

  return (
    <div className="overflow-x-auto pb-1 pt-4 px-2">
      <ol className="flex min-w-max items-stretch gap-3">
        {stages.map((stage, index) => (
          <li key={stage.name} className="flex items-center gap-3">
            <div className={`w-44 rounded-2xl border p-3 shadow-sm ${nodeStyles[stage.status]}`}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="truncate font-mono text-xs font-semibold">{stage.name}</span>
                <StatusBadge status={mapStageStatus(stage.status)} />
              </div>
              <p className="font-mono text-xs font-medium opacity-80">{stage.durationLabel}</p>
            </div>
            {index < stages.length - 1 ? (
              <div className="h-0.5 w-8 bg-earth-200" aria-hidden="true" />
            ) : null}
          </li>
        ))}
      </ol>
    </div>
  );
}
