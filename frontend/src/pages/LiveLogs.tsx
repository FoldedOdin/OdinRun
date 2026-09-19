import type { ReactElement } from "react";
import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import LogViewer from "../components/LogViewer";
import type { LogLine } from "../hooks/useLogStream";
import { useLogStream } from "../hooks/useLogStream";
import { filterLogLines, formatLogLines } from "./liveLogsHelpers";

/**
 * Subscribes to the WebSocket log stream for an active run and renders rolling output.
 */
export default function LiveLogs(): ReactElement {
  const { id } = useParams();
  const { state, reconnect } = useLogStream(id);
  const [query, setQuery] = useState("");
  const [pausedLines, setPausedLines] = useState<LogLine[] | null>(null);

  const liveLines = state.status === "open" ? state.lines : [];
  const displayLines = pausedLines ?? liveLines;
  const filteredLines = useMemo(() => filterLogLines(displayLines, query), [displayLines, query]);
  const text = formatLogLines(filteredLines);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-earth-900">Live logs</h2>
          <p className="text-sm text-earth-500">Run id: {id ?? "unknown"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="rounded-2xl border border-earth-300 px-3 py-1.5 text-sm text-earth-900 hover:bg-earth-200"
            onClick={() => {
              if (pausedLines === null) {
                setPausedLines(liveLines);
              } else {
                setPausedLines(null);
              }
            }}
          >
            {pausedLines === null ? "Pause" : "Resume"}
          </button>
          <button
            type="button"
            className="rounded-2xl border border-earth-300 px-3 py-1.5 text-sm text-earth-900 hover:bg-earth-200"
            onClick={() => {
              setPausedLines(null);
              reconnect();
            }}
          >
            Reconnect
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md p-3 text-sm text-earth-800">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p>
            Status: <span className="font-mono text-earth-900">{state.status}</span>
            {pausedLines !== null ? <span className="ml-2 text-amber-600">paused view</span> : null}
          </p>
          <p className="font-mono text-xs text-earth-600">
            showing {String(filteredLines.length)} / {String(displayLines.length)}
          </p>
        </div>
        {state.status === "error" ? <p className="text-amber-700">{state.message}</p> : null}
        {state.status === "closed" ? <p className="text-earth-500">{state.reason}</p> : null}
      </div>

      <div className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md p-3">
        <label
          className="block text-xs font-medium uppercase tracking-wide text-earth-600"
          htmlFor="logSearch"
        >
          Search logs
        </label>
        <input
          id="logSearch"
          className="mt-2 w-full rounded-2xl border border-earth-300 bg-white/40 px-3 py-2 font-mono text-sm text-earth-900"
          placeholder="stage name, error text, package name..."
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
          }}
        />
      </div>

      <LogViewer text={text.length > 0 ? text : "Waiting for log lines…"} />
    </div>
  );
}
