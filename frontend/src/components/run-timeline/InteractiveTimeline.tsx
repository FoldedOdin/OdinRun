import React from "react";
import StageTimelineItem from "./StageTimelineItem";
import { RunView } from "./types";

export default function InteractiveTimeline({ run }: { run: RunView }): React.ReactElement {
  return (
    <div className="relative border-l border-slate-700/50 ml-4 sm:ml-8 space-y-6 pb-4">
      {run.stages.map((stage, index) => {
        const isLast = index === run.stages.length - 1;
        return (
          <StageTimelineItem
            key={stage.name}
            stage={stage}
            runId={run.id}
            isLast={isLast && (run.status === "success" || run.status === "failed" || run.status === "cancelled")}
          />
        );
      })}
      
      {/* End of run marker if finished */}
      {(run.status === "success" || run.status === "failed" || run.status === "cancelled") && (
        <div className="relative pl-6 sm:pl-8">
          <div className="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full bg-slate-500 ring-4 ring-slate-950"></div>
          <div className="flex items-center gap-4 text-sm">
            <span className="font-mono text-xs text-slate-500 hidden sm:block">
              {/* Dummy time for end marker since we don't have run end time readily available */}
            </span>
            <span className="font-semibold text-slate-400">Run {run.status}</span>
          </div>
        </div>
      )}
    </div>
  );
}
