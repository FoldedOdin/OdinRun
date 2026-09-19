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
      <div className="rounded-2xl border border-earth-300 bg-earth-50 p-4 text-sm text-earth-600">
        No stages yet. If this run is queued/running, open live logs to watch stages appear.
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-5 shadow-sm">
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-earth-200 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-earth-50 text-earth-700">
            <GitCommit className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-earth-950 tracking-tight">Execution Timeline</h3>
            <p className="text-xs text-earth-600">
              Interactive timeline, debugging, and stage performance
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-2xl border border-earth-300 bg-earth-50 p-1">
          <button
            onClick={() => { setViewMode("interactive"); }}
            className={`flex items-center justify-center flex-1 sm:flex-none gap-1.5 rounded-2xl px-3 py-1.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400 ${
              viewMode === "interactive"
                ? "bg-white/60 backdrop-blur-md ring-1 ring-white/50 text-earth-950 shadow-sm font-semibold border border-earth-300/50"
                : "text-earth-600 hover:text-earth-800 hover:bg-earth-100/50"
            }`}
          >
            Interactive
          </button>
          <button
            onClick={() => { setViewMode("waterfall"); }}
            className={`flex items-center justify-center flex-1 sm:flex-none gap-1.5 rounded-2xl px-3 py-1.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400 ${
              viewMode === "waterfall"
                ? "bg-white/60 backdrop-blur-md ring-1 ring-white/50 text-earth-950 shadow-sm font-semibold border border-earth-300/50"
                : "text-earth-600 hover:text-earth-800 hover:bg-earth-100/50"
            }`}
          >
            Waterfall
          </button>
          <button
            onClick={() => { setViewMode("flow"); }}
            className={`flex items-center justify-center flex-1 sm:flex-none gap-1.5 rounded-2xl px-3 py-1.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400 ${
              viewMode === "flow"
                ? "bg-white/60 backdrop-blur-md ring-1 ring-white/50 text-earth-950 shadow-sm font-semibold border border-earth-300/50"
                : "text-earth-600 hover:text-earth-800 hover:bg-earth-100/50"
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
