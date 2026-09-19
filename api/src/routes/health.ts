import { Router } from "express";
import { getSystemHealth } from "../services/healthCheckService.js";

export const healthRouter = Router();

healthRouter.get("/health", async (_req, res) => {
  const health = await getSystemHealth();

  res.status(200).json({
    status: health.status === "down" ? "down" : "ok",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memoryUsage: process.memoryUsage(),
    services: {
      mongo: health.components.database.status, // legacy field
      database: health.components.database,
      api: "up",
      queue: health.components.queue,
      runners: health.components.runners,
    },
    ...health, // merge the new fields to top level
  });
});

healthRouter.get("/api/health/details", async (_req, res) => {
  const health = await getSystemHealth();
  res.status(200).json(health);
});
