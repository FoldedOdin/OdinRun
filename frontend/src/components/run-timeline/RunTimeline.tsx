import React, { useState } from "react";
import InteractiveTimeline from "./InteractiveTimeline";
import WaterfallView from "./WaterfallView";
import FlowView from "./FlowView";
import { RunView } from "./types";
import { GitCommit } from "lucide-react";

export default function RunTimeline({ run }: { run: RunView }): React.ReactElement | null {
  const [viewMode, setViewMode] = useState<"interactive" | "waterfall" | "flow">("interactive");

  if (run.stages.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-500">
        No stages yet. If this run is queued/running, open live logs to watch stages appear.
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-storm-50 text-storm-600">
            <GitCommit className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-900 tracking-tight">Execution Timeline</h3>
            <p className="text-xs text-slate-500">
              Interactive timeline, debugging, and stage performance
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
          <button
            onClick={() => { setViewMode("interactive"); }}
            className={`flex items-center justify-center flex-1 sm:flex-none gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-storm-400 ${
              viewMode === "interactive"
                ? "bg-white text-slate-900 shadow-sm font-semibold border border-slate-200/50"
                : "text-slate-500 hover:text-slate-700 hover:bg-slate-100/50"
            }`}
          >
            Interactive
          </button>
          <button
            onClick={() => { setViewMode("waterfall"); }}
            className={`flex items-center justify-center flex-1 sm:flex-none gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-storm-400 ${
              viewMode === "waterfall"
                ? "bg-white text-slate-900 shadow-sm font-semibold border border-slate-200/50"
                : "text-slate-500 hover:text-slate-700 hover:bg-slate-100/50"
            }`}
          >
            Waterfall
          </button>
          <button
            onClick={() => { setViewMode("flow"); }}
            className={`flex items-center justify-center flex-1 sm:flex-none gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-storm-400 ${
              viewMode === "flow"
                ? "bg-white text-slate-900 shadow-sm font-semibold border border-slate-200/50"
                : "text-slate-500 hover:text-slate-700 hover:bg-slate-100/50"
            }`}
          >
            Flow
          </button>
        </div>
      </div>

      {viewMode === "interactive" && <InteractiveTimeline run={run} />}
      {viewMode === "waterfall" && <WaterfallView stages={run.stages} />}
      {viewMode === "flow" && <FlowView stages={run.stages} />}
    </section>
  );
}
