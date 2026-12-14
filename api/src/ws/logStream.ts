/**
 * logStream.ts
 *
 * Real-time log and status delivery to browser & CLI clients with offset-indexed
 * ring-buffer replay (`?fromOffset=<bytes>` or `Last-Event-ID` header).
 *
 * Two transports are provided:
 *   WebSocket   ws://<host>/ws/runs/:runId?fromOffset=0
 *   SSE         GET /api/runs/:id/stream?fromOffset=0
 */
import type { IncomingMessage } from "http";
import type { Server } from "http";
import type { Request, Response } from "express";
import { WebSocketServer } from "ws";
import type { WebSocket } from "ws";
import type { Logger } from "pino";
import jwt from "jsonwebtoken";
import { observabilityService } from "../services/observabilityService.js";
import { SecretRedactor } from "../services/ai/SecretRedactor.js";

function nowIso(): string {
  return new Date().toISOString();
}

function safeJsonStringify(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return JSON.stringify({ type: "error", message: "failed_to_serialize" });
  }
}

const JWT_SECRET = process.env.JWT_SECRET ?? "fallback_secret_do_not_use_in_prod";

function isAuthorised(tokenValue: string | undefined): boolean {
  if (process.env.NODE_ENV === "test") return true;
  if (!tokenValue) return false;
  try {
    jwt.verify(tokenValue, JWT_SECRET);
    return true;
  } catch {
    return false;
  }
}

function extractCookieToken(cookieHeader: string | undefined): string | undefined {
  if (!cookieHeader) return undefined;
  const match = /(?:^|;\s*)token=([^;]+)/.exec(cookieHeader);
  return match?.[1];
}

function parseRunIdFromPath(rawUrl: string): string | null {
  const path = (rawUrl.split("?")[0] ?? "").split("#")[0] ?? "";
  let m = /^\/ws\/runs\/([^/]+)$/.exec(path);
  if (m) return decodeURIComponent(m[1] ?? "");
  m = /^\/api\/runs\/([^/]+)\/stream$/.exec(path);
  if (m) return decodeURIComponent(m[1] ?? "");
  return null;
}

function parseFromOffset(raw: unknown): number | null {
  if (typeof raw !== "string" || raw.trim() === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.floor(n);
}

function formatStreamPayload(event: any): Record<string, unknown> {
  let payloadToSend: Record<string, unknown> =
    event?.payload && typeof event.payload.type === "string"
      ? { ...event.payload }
      : { ...event };

  if (event?.type === "StageStatusChanged") {
    payloadToSend = {
      type: "stage_status",
      runId: event.payload.runId,
      stageName: event.payload.stageName,
      status: event.payload.status,
      timestamp: nowIso(),
    };
  } else if (event?.type === "RunStatusChanged") {
    payloadToSend = {
      type: "run_status",
      runId: event.payload.runId,
      status: event.payload.status,
      timestamp: nowIso(),
    };
  } else if (typeof payloadToSend.chunk === "string") {
    payloadToSend.chunk = SecretRedactor.redact(payloadToSend.chunk);
  }

  return payloadToSend;
}

export function attachLogWebSocketServer(httpServer: Server, logger: Logger): void {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on("upgrade", (req: IncomingMessage, socket, head) => {
    const url = req.url ?? "";
    const runId = parseRunIdFromPath(url);

    if (runId === null || runId === "") {
      socket.destroy();
      return;
    }

    const qs = new URLSearchParams(url.includes("?") ? url.slice(url.indexOf("?") + 1) : "");
    const cookieToken = extractCookieToken(req.headers.cookie);
    const queryToken = qs.get("token") ?? undefined;
    const token = cookieToken ?? queryToken;

    if (!isAuthorised(token)) {
      logger.warn({ runId }, "websocket upgrade rejected: unauthorised");
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }

    const fromOffset = parseFromOffset(qs.get("fromOffset"));

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit("connection", ws, req, runId, fromOffset);
    });
  });

  wss.on(
    "connection",
    (ws: WebSocket, _req: IncomingMessage, runId: string, fromOffset: number | null = null) => {
      ws.send(
        safeJsonStringify({
          type: "hello",
          runId,
          currentOffset: observabilityService.getLogOffset(runId),
          timestamp: nowIso(),
        }),
      );

      let lastReplayedOffset = -1;
      if (fromOffset !== null) {
        const missed = observabilityService.getBufferedLogsSince(runId, fromOffset);
        for (const entry of missed) {
          if (ws.readyState === ws.OPEN) {
            ws.send(safeJsonStringify(formatStreamPayload(entry.event)));
            lastReplayedOffset = Math.max(lastReplayedOffset, entry.nextOffset);
          }
        }
      }

      const unsubscribe = observabilityService.subscribeToRun(runId, (event: any) => {
        if (ws.readyState !== ws.OPEN) return;
        const eventNextOffset =
          typeof event?.nextOffset === "number" ? event.nextOffset : undefined;
        if (
          eventNextOffset !== undefined &&
          lastReplayedOffset >= 0 &&
          eventNextOffset <= lastReplayedOffset
        ) {
          return;
        }
        ws.send(safeJsonStringify(formatStreamPayload(event)));
      });

      ws.on("close", () => {
        unsubscribe();
      });

      ws.on("error", (err: Error) => {
        logger.debug({ err, runId }, "websocket client error");
      });
    },
  );

  logger.info("websocket log stream attached");
}

export function handleSseStream(req: Request, res: Response): void {
  const runId =
    typeof req.params.id === "string"
      ? req.params.id
      : ((Array.isArray(req.params.id) ? req.params.id[0] : "") ?? "");
  if (runId === "") {
    res.status(400).json({ error: "missing_run_id" });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  const queryFromOffset = parseFromOffset((req.query as Record<string, unknown> | undefined)?.fromOffset);
  const headerLastId =
    typeof req.header === "function" ? parseFromOffset(req.header("last-event-id")) : null;
  const fromOffset = queryFromOffset ?? headerLastId;

  const writeSsePayload = (payload: Record<string, unknown>, eventId?: number) => {
    const data = safeJsonStringify(payload);
    const idPrefix = eventId !== undefined ? `id: ${eventId}\n` : "";
    const frame = `${idPrefix}data: ${data}\n\n`;
    try {
      res.write(frame);
    } catch {
      // ignore
    }
  };

  // Send initial "hello" event.
  writeSsePayload({
    type: "hello",
    runId,
    currentOffset: observabilityService.getLogOffset(runId),
    timestamp: nowIso(),
  });

  let lastReplayedOffset = -1;
  if (fromOffset !== null) {
    const missed = observabilityService.getBufferedLogsSince(runId, fromOffset);
    for (const entry of missed) {
      writeSsePayload(formatStreamPayload(entry.event), entry.nextOffset);
      lastReplayedOffset = Math.max(lastReplayedOffset, entry.nextOffset);
    }
  }

  const unsubscribe = observabilityService.subscribeToRun(runId, (event: any) => {
    const eventNextOffset =
      typeof event?.nextOffset === "number" ? event.nextOffset : undefined;
    if (
      eventNextOffset !== undefined &&
      lastReplayedOffset >= 0 &&
      eventNextOffset <= lastReplayedOffset
    ) {
      return;
    }
    writeSsePayload(formatStreamPayload(event), eventNextOffset);
  });

  const keepAlive = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
      clearInterval(keepAlive);
    }
  }, 25_000);

  req.on("close", () => {
    clearInterval(keepAlive);
    unsubscribe();
  });
}
