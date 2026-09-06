import React, { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import StatusBadge from "../StatusBadge";
import StageDetailPanel from "./StageDetailPanel";
import { StageView } from "./types";

const statusDotColors = {
  pending: "bg-slate-300 ring-slate-100",
  running: "bg-latte-400 ring-latte-100 animate-pulse",
  success: "bg-emerald-400 ring-emerald-100",
  failed: "bg-rose-400 ring-rose-100",
  skipped: "bg-amber-400 ring-amber-100",
};

export default function StageTimelineItem({
  stage,
  runId,
  _isLast,
}: {
  stage: StageView;
  runId: string;
  _isLast?: boolean;
}): React.ReactElement {
  const [expanded, setExpanded] = useState(stage.status === "failed"); // auto-expand failures

  // Format timestamp (e.g. "09:41:02")
  const startTime = stage.startedAt
    ? new Date(stage.startedAt).toLocaleTimeString("en-US", {
        hour12: false,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : "--:--:--";

  const mappedStatus =
    stage.status === "pending"
      ? "queued"
      : stage.status === "skipped"
        ? "cancelled"
        : stage.status;

  return (
    <div className="relative pl-6 sm:pl-8">
      {/* Timeline Dot */}
      <div
        className={`absolute -left-[5px] top-2 h-2.5 w-2.5 rounded-full ring-4 ${
          statusDotColors[stage.status]
        }`}
      />

      {/* Row Header (Clickable) */}
      <div
        className="group flex cursor-pointer flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 rounded-2xl p-2.5 hover:bg-latte-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-latte-400 focus-visible:bg-latte-50"
        onClick={() => { setExpanded(!expanded); }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setExpanded(!expanded);
          }
        }}
      >
        <div className="flex items-center gap-3 sm:gap-4">
          <span className="font-mono text-xs font-medium text-latte-600 w-16 shrink-0">{startTime}</span>
          <span className="font-semibold text-latte-800 group-hover:text-latte-950 transition-colors">
            {stage.name}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs font-medium text-latte-600">{stage.durationLabel}</span>
          <StatusBadge status={mappedStatus} />
          <span className="text-latte-500 group-hover:text-latte-700 transition-colors">
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </div>
      </div>

      {/* Expanded Panel */}
      {expanded && (
        <div className="mt-2 ml-4 sm:ml-20 mb-4 overflow-hidden">
          <StageDetailPanel runId={runId} stage={stage} />
        </div>
      )}
    </div>
  );
}
