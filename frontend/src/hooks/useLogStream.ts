import { useCallback, useEffect, useRef, useState } from "react";
import { apiGetJson } from "../api/client";

export interface LogLine {
  stageName: string;
  line: string;
  timestamp: string;
}

export interface StageMetricsSample {
  timestamp: string;
  stageName: string;
  cpuPercent: number;
  memoryBytes: number;
  memoryLimitBytes: number;
  networkRx?: number;
  networkTx?: number;
  blockRead?: number;
  blockWrite?: number;
}

type LogStreamEvent =
  | { type: "hello"; runId: string; timestamp: string }
  | { type: "log"; runId: string; stageName: string; chunk: string; timestamp: string }
  | { type: "stage_status"; runId: string; stageName: string; status: string; timestamp: string }
  | { type: "run_status"; runId: string; status: string; timestamp: string }
  | {
      type: "StageMetricsUpdated";
      runId: string;
      stageName: string;
      cpuPercent: number;
      memoryBytes: number;
      memoryLimitBytes: number;
      networkRx?: number;
      networkTx?: number;
      blockRead?: number;
      blockWrite?: number;
      occurredAt?: string;
    };

export type LogStreamState =
  | { status: "idle" }
  | { status: "connecting" }
  | { status: "open"; lines: LogLine[] }
  | { status: "closed"; reason: string }
  | { status: "error"; message: string };

export function parseLogStreamEvent(raw: string): LogStreamEvent | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const type = (parsed as Record<string, unknown>).type;
    if (type === "hello") {
      const runId = (parsed as Record<string, unknown>).runId;
      const timestamp = (parsed as Record<string, unknown>).timestamp;
      if (typeof runId === "string" && typeof timestamp === "string")
        return { type, runId, timestamp };
      return null;
    }
    if (type === "log") {
      const runId = (parsed as Record<string, unknown>).runId;
      const stageName = (parsed as Record<string, unknown>).stageName;
      const chunk = (parsed as Record<string, unknown>).chunk;
      const timestamp = (parsed as Record<string, unknown>).timestamp;
      if (
        typeof runId === "string" &&
        typeof stageName === "string" &&
        typeof chunk === "string" &&
        typeof timestamp === "string"
      ) {
        return { type, runId, stageName, chunk, timestamp };
      }
      return null;
    }
    if (type === "stage_status") {
      const runId = (parsed as Record<string, unknown>).runId;
      const stageName = (parsed as Record<string, unknown>).stageName;
      const status = (parsed as Record<string, unknown>).status;
      const timestamp = (parsed as Record<string, unknown>).timestamp;
      if (
        typeof runId === "string" &&
        typeof stageName === "string" &&
        typeof status === "string" &&
        typeof timestamp === "string"
      ) {
        return { type, runId, stageName, status, timestamp };
      }
      return null;
    }
    if (type === "run_status") {
      const runId = (parsed as Record<string, unknown>).runId;
      const status = (parsed as Record<string, unknown>).status;
      const timestamp = (parsed as Record<string, unknown>).timestamp;
      if (typeof runId === "string" && typeof status === "string" && typeof timestamp === "string")
        return { type, runId, status, timestamp };
      return null;
    }
    if (type === "StageMetricsUpdated") {
      const runId = (parsed as Record<string, unknown>).runId;
      const stageName = (parsed as Record<string, unknown>).stageName;
      const cpuPercent = (parsed as Record<string, unknown>).cpuPercent;
      const memoryBytes = (parsed as Record<string, unknown>).memoryBytes;
      const memoryLimitBytes = (parsed as Record<string, unknown>).memoryLimitBytes;
      if (
        typeof runId === "string" &&
        typeof stageName === "string" &&
        typeof cpuPercent === "number" &&
        typeof memoryBytes === "number"
      ) {
        return {
          type: "StageMetricsUpdated",
          runId,
          stageName,
          cpuPercent,
          memoryBytes,
          memoryLimitBytes: typeof memoryLimitBytes === "number" ? memoryLimitBytes : 0,
          networkRx: typeof (parsed as Record<string, unknown>).networkRx === "number" ? ((parsed as Record<string, unknown>).networkRx as number) : 0,
          networkTx: typeof (parsed as Record<string, unknown>).networkTx === "number" ? ((parsed as Record<string, unknown>).networkTx as number) : 0,
          blockRead: typeof (parsed as Record<string, unknown>).blockRead === "number" ? ((parsed as Record<string, unknown>).blockRead as number) : 0,
          blockWrite: typeof (parsed as Record<string, unknown>).blockWrite === "number" ? ((parsed as Record<string, unknown>).blockWrite as number) : 0,
          occurredAt: typeof (parsed as Record<string, unknown>).occurredAt === "string" ? ((parsed as Record<string, unknown>).occurredAt as string) : undefined,
        };
      }
      return null;
    }
    return null;
  } catch {
    return null;
  }
}

export function splitLinesPreservingRemainder(input: string): {
  lines: string[];
  remainder: string;
} {
  const normalized = input.replaceAll("\r\n", "\n");
  const parts = normalized.split("\n");
  if (parts.length <= 1) return { lines: [], remainder: normalized };
  const remainder = parts.pop() ?? "";
  return { lines: parts, remainder };
}

/**
 * Opens a WebSocket to `/ws/runs/:id` and accumulates structured log events and live metrics.
 */
export function useLogStream(runId: string | undefined): {
  state: LogStreamState;
  metricsHistory: StageMetricsSample[];
  reconnect: () => void;
} {
  const [state, setState] = useState<LogStreamState>({ status: "idle" });
  const [metricsHistory, setMetricsHistory] = useState<StageMetricsSample[]>([]);
  const socketRef = useRef<WebSocket | null>(null);
  const linesRef = useRef<LogLine[]>([]);
  const metricsRef = useRef<StageMetricsSample[]>([]);
  const partialByStageRef = useRef<Record<string, string>>({});
  const maxLines = 5000;
  const maxMetricsSamples = 500;

  const connect = useCallback(() => {
    if (runId === undefined || runId === "") {
      setState({ status: "error", message: "missing run id" });
      return;
    }

    socketRef.current?.close();
    linesRef.current = [];
    metricsRef.current = [];
    partialByStageRef.current = {};
    setState({ status: "connecting" });
    setMetricsHistory([]);


    const fetchHistory = async () => {
      try {
        const runData = (await apiGetJson(`/api/runs/${runId}`)) as {
          stages?: { name?: string; finishedAt?: string; startedAt?: string }[];
        };
        if (!Array.isArray(runData.stages)) return;
        const initialLogLines: LogLine[] = [];
        for (const stage of runData.stages) {
          if (!stage.name) continue;
          try {
            const logData = (await apiGetJson(`/api/runs/${runId}/stages/${stage.name}/logs`)) as {
              logs?: string;
            };
            if (typeof logData.logs === "string" && logData.logs.trim() !== "") {
              const rawLines = logData.logs.replaceAll("\r\n", "\n").split("\n");
              for (const line of rawLines) {
                if (line) {
                  initialLogLines.push({
                    stageName: stage.name,
                    line,
                    timestamp: stage.finishedAt || stage.startedAt || new Date().toISOString(),
                  });
                }
              }
            }
          } catch {
            // ignore missing stage log
          }
        }
        if (initialLogLines.length > 0) {
          linesRef.current = [...initialLogLines, ...linesRef.current].slice(-maxLines);
          setState((prev) =>
            prev.status === "open" || prev.status === "connecting"
              ? { status: "open", lines: linesRef.current }
              : prev,
          );
        }
      } catch {
        // ignore
      }
    };
    fetchHistory().catch(() => undefined);

    let baseWs = import.meta.env.VITE_WS_URL;
    if (!baseWs || baseWs.includes("localhost")) {
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      baseWs = `${protocol}//${window.location.host}`;
    }
    const url = `${baseWs.replace(/\/$/, "")}/ws/runs/${runId}`;
    const ws = new WebSocket(url);
    socketRef.current = ws;

    ws.onopen = () => {
      setState({ status: "open", lines: linesRef.current });
    };

    ws.onmessage = (event) => {
      const raw = typeof event.data === "string" ? event.data : "";
      const parsed = parseLogStreamEvent(raw);
      if (parsed === null) {
        // Do not add unparsed internal messages or empty lines if it looks like raw json
        if (raw.startsWith("{") && raw.endsWith("}")) return;
        linesRef.current = [
          ...linesRef.current,
          { stageName: "stream", line: raw, timestamp: new Date().toISOString() },
        ].slice(-maxLines);
        setState({ status: "open", lines: linesRef.current });
        return;
      }

      if (parsed.type === "StageMetricsUpdated") {
        const sample: StageMetricsSample = {
          timestamp: parsed.occurredAt || new Date().toISOString(),
          stageName: parsed.stageName,
          cpuPercent: parsed.cpuPercent,
          memoryBytes: parsed.memoryBytes,
          memoryLimitBytes: parsed.memoryLimitBytes,
          networkRx: parsed.networkRx,
          networkTx: parsed.networkTx,
          blockRead: parsed.blockRead,
          blockWrite: parsed.blockWrite,
        };
        metricsRef.current = [...metricsRef.current, sample].slice(-maxMetricsSamples);
        setMetricsHistory([...metricsRef.current]);
        return;
      }

      if (parsed.type === "log") {
        const prevPartial = partialByStageRef.current[parsed.stageName] ?? "";
        const joined = `${prevPartial}${parsed.chunk}`;
        const { lines, remainder } = splitLinesPreservingRemainder(joined);
        partialByStageRef.current[parsed.stageName] = remainder;
        if (lines.length > 0) {
          const next = [
            ...linesRef.current,
            ...lines.map((line) => ({
              stageName: parsed.stageName,
              line,
              timestamp: parsed.timestamp,
            })),
          ].slice(-maxLines);
          linesRef.current = next;
          setState({ status: "open", lines: next });
        }
        return;
      }

      if (parsed.type === "stage_status") {
        const next = [
          ...linesRef.current,
          {
            stageName: parsed.stageName,
            line: `stage ${parsed.stageName} -> ${parsed.status}`,
            timestamp: parsed.timestamp,
          },
        ].slice(-maxLines);
        linesRef.current = next;
        setState({ status: "open", lines: next });
        return;
      }

      if (parsed.type === "run_status") {
        const next = [
          ...linesRef.current,
          { stageName: "run", line: `run -> ${parsed.status}`, timestamp: parsed.timestamp },
        ].slice(-maxLines);
        linesRef.current = next;
        setState({ status: "open", lines: next });
        return;
      }
    };

    ws.onerror = () => {
      setState({ status: "error", message: "websocket error" });
    };

    ws.onclose = (event) => {
      setState({ status: "closed", reason: event.reason || "connection closed" });
    };
  }, [runId]);

  useEffect(() => {
    connect();
    return () => {
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [connect]);

  return { state, metricsHistory, reconnect: connect };
}
