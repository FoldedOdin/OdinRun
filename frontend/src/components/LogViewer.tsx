import React, { useEffect, useRef, useMemo } from "react";

export interface LogViewerProps {
  text: string;
}

export interface AnsiSegment {
  text: string;
  className: string;
}

// eslint-disable-next-line react-refresh/only-export-components
export function parseAnsiLine(line: string): AnsiSegment[] {
  // eslint-disable-next-line no-control-regex
  const regex = /\x1b\[([0-9;]*)m|\u001b\[([0-9;]*)m/g;
  let match: RegExpExecArray | null;
  let currentIndex = 0;
  let activeColor = "";
  let isBold = false;
  const segments: AnsiSegment[] = [];

  while ((match = regex.exec(line)) !== null) {
    const textChunk = line.substring(currentIndex, match.index);
    if (textChunk.length > 0) {
      const classes = [activeColor, isBold ? "font-bold" : ""].filter(Boolean).join(" ");
      segments.push({ text: textChunk, className: classes });
    }
    currentIndex = regex.lastIndex;

    const codes = (match[1] || match[2] || "0").split(";");
    for (const code of codes) {
      const c = parseInt(code, 10) || 0;
      if (c === 0) {
        activeColor = "";
        isBold = false;
      } else if (c === 1) {
        isBold = true;
      } else if (c === 30) activeColor = "text-earth-600";
      else if (c === 31) activeColor = "text-rose-400 font-semibold";
      else if (c === 32) activeColor = "text-emerald-400 font-semibold";
      else if (c === 33) activeColor = "text-amber-300 font-semibold";
      else if (c === 34) activeColor = "text-blue-400";
      else if (c === 35) activeColor = "text-violet-400";
      else if (c === 36) activeColor = "text-cyan-400";
      else if (c === 37) activeColor = "text-slate-100";
      else if (c === 90) activeColor = "text-earth-600";
      else if (c === 91) activeColor = "text-rose-300 font-semibold";
      else if (c === 92) activeColor = "text-emerald-300 font-semibold";
      else if (c === 93) activeColor = "text-amber-200 font-semibold";
      else if (c === 94) activeColor = "text-blue-300";
      else if (c === 95) activeColor = "text-violet-300";
      else if (c === 96) activeColor = "text-cyan-300";
    }
  }

  const remaining = line.substring(currentIndex);
  if (remaining.length > 0) {
    const classes = [activeColor, isBold ? "font-bold" : ""].filter(Boolean).join(" ");
    segments.push({ text: remaining, className: classes });
  }

  return segments;
}

/**
 * Enhanced semantic log line renderer.
 * Handles both raw ANSI escape codes and semantic log pattern highlighting (npm notice, warn, errors, success checkmarks, timestamps, stage tags).
 */
export const FormattedLogLine: React.FC<{ line: string }> = ({ line }) => {
  // 1. Extract optional timestamp prefix: [2026-08-01T06:30:42.920Z]
  let remainingLine = line;
  let timestamp: string | null = null;
  let stageName: string | null = null;

  const tsMatch = /^\[([^\]]+)\]\s*/.exec(remainingLine);
  if (tsMatch) {
    timestamp = tsMatch[1];
    remainingLine = remainingLine.slice(tsMatch[0].length);
  }

  // 2. Extract optional stage prefix: lint: or build:
  const stageMatch = /^([a-zA-Z0-9_-]+):\s*/.exec(remainingLine);
  if (stageMatch) {
    stageName = stageMatch[1];
    remainingLine = remainingLine.slice(stageMatch[0].length);
  }

  // Check if remaining message contains ANSI escape codes
  // eslint-disable-next-line no-control-regex
  const hasAnsi = /\x1b\[|\u001b\[/.test(remainingLine);

  return (
    <div className="flex flex-wrap items-baseline gap-x-1.5 leading-relaxed hover:bg-slate-900/40 px-1 py-0.5 rounded transition-colors font-mono text-xs">
      {/* Timestamp */}
      {timestamp && (
        <span className="text-earth-600/80 font-mono text-[11px] select-none">
          [{new Date(timestamp).toLocaleTimeString()}]
        </span>
      )}

      {/* Stage Tag */}
      {stageName && (
        <span className="inline-flex items-center rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.2 font-mono text-[11px] font-semibold text-cyan-300 select-none">
          {stageName}
        </span>
      )}

      {/* Message Content */}
      <span className="flex-1">
        {hasAnsi ? (
          parseAnsiLine(remainingLine).map((seg, idx) => (
            <span key={idx} className={seg.className || undefined}>
              {seg.text}
            </span>
          ))
        ) : (
          renderSemanticText(remainingLine)
        )}
      </span>
    </div>
  );
};

/**
 * Render plain log text with semantic color syntax highlighting.
 */
function renderSemanticText(text: string): React.ReactNode {
  const lower = text.toLowerCase();

  // Success / Checkmarks
  if (text.includes("✔") || text.includes("✓") || lower.includes("no eslint warnings") || lower.includes("passed") || lower.includes("success")) {
    return <span className="font-semibold text-emerald-400">{text}</span>;
  }

  // npm notice / info
  if (lower.includes("npm notice") || lower.startsWith("info ")) {
    const parts = text.split(/(npm notice|info\b)/i);
    return (
      <span>
        {parts.map((p, i) =>
          p.toLowerCase() === "npm notice" || p.toLowerCase() === "info" ? (
            <span key={i} className="font-bold text-sky-400 bg-sky-500/10 px-1 rounded">
              {p}
            </span>
          ) : (
            <span key={i} className="text-slate-300">{p}</span>
          )
        )}
      </span>
    );
  }

  // npm warn / deprecations / warnings
  if (lower.includes("npm warn") || lower.includes("warning") || lower.includes("deprecated")) {
    const parts = text.split(/(npm warn|warning|deprecated\b)/i);
    return (
      <span>
        {parts.map((p, i) => {
          const l = p.toLowerCase();
          if (l === "npm warn" || l === "warning" || l === "deprecated") {
            return (
              <span key={i} className="font-bold text-amber-300 bg-amber-500/10 px-1 rounded">
                {p}
              </span>
            );
          }
          return <span key={i} className="text-amber-200/90">{p}</span>;
        })}
      </span>
    );
  }

  // Errors / Failures
  if (lower.includes("error") || lower.includes("failed") || lower.includes("npm err!") || lower.includes("fatal:")) {
    return <span className="font-bold text-rose-400">{text}</span>;
  }

  // Command / script execution lines: e.g. > kpm-clinic@0.1.0 lint
  if (text.trim().startsWith(">") || text.trim().startsWith("$")) {
    return <span className="font-semibold text-violet-300">{text}</span>;
  }

  // URL links highlighting
  if (text.includes("http://") || text.includes("https://")) {
    const parts = text.split(/(https?:\/\/[^\s]+)/g);
    return (
      <span>
        {parts.map((p, i) =>
          p.startsWith("http://") || p.startsWith("https://") ? (
            <a
              key={i}
              href={p}
              target="_blank"
              rel="noreferrer"
              className="text-cyan-400 underline hover:text-cyan-300"
            >
              {p}
            </a>
          ) : (
            <span key={i} className="text-slate-200">{p}</span>
          )
        )}
      </span>
    );
  }

  // Default log line text
  return <span className="text-slate-200">{text}</span>;
}

/**
 * Renders monospace log output with ANSI color highlights and keeps the viewport pinned to the latest lines.
 */
export default function LogViewer({ text }: LogViewerProps): ReactElement {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [text]);

  const lines = useMemo(() => text.split("\n"), [text]);

  return (
    <pre className="max-h-96 overflow-auto rounded-2xl border border-slate-800/80 bg-black/80 p-4 font-mono text-xs text-slate-100 shadow-inner backdrop-blur-md">
      {lines.map((line, lineIdx) => (
        <FormattedLogLine key={lineIdx} line={line} />
      ))}
      <div ref={bottomRef} />
    </pre>
  );
}
