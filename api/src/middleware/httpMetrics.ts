import type { RequestHandler } from "express";
import { runWithObservabilityContext } from "../services/observabilityService.js";
import { prometheusSink } from "../services/prometheusSink.js";

function parseTraceparent(header: string | undefined): { traceId?: string; spanId?: string } {
  if (!header) return {};
  const parts = header.trim().split("-");
  if (parts.length !== 4) return {};
  const [, traceId, spanId] = parts;
  if (!traceId || !spanId || !/^[0-9a-f]{32}$/i.test(traceId) || !/^[0-9a-f]{16}$/i.test(spanId)) {
    return {};
  }
  return { traceId, spanId };
}

export const httpMetricsMiddleware: RequestHandler = (req, res, next) => {
  const startNs = process.hrtime.bigint();
  const routePath = (): string => {
    const route = req.route as { path?: unknown } | undefined;
    if (route && typeof route.path === "string") {
      return `${req.baseUrl}${route.path}`;
    }
    return "unmatched";
  };

  res.on("finish", () => {
    const durationSeconds = Number(process.hrtime.bigint() - startNs) / 1e9;
    prometheusSink.recordHttpRequest(req.method, routePath(), res.statusCode, durationSeconds);
  });

  const { traceId, spanId } = parseTraceparent(req.header("traceparent"));
  const requestId = req.requestId;

  runWithObservabilityContext(
    {
      requestId,
      correlationId: requestId,
      ...(traceId ? { traceId } : {}),
      ...(spanId ? { spanId } : {}),
    },
    () => {
      next();
    },
  );
};
