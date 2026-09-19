import { Router } from "express";
import { requireInternalApiKey } from "../middleware/requireInternalApiKey.js";
import { runnerService } from "../services/runnerService.js";

export const runnersRouter = Router();

runnersRouter.post("/internal/runners/register", requireInternalApiKey, async (req, res, next) => {
  try {
    const raw = req.header("x-runner-id");
    const runnerId = raw && raw.trim() !== "" ? raw.trim() : "legacy-runner";

    const body = (req.body ?? {}) as Record<string, unknown>;
    const info = {
      version: typeof body.version === "string" ? body.version : undefined,
      hostname: typeof body.hostname === "string" ? body.hostname : undefined,
      platform: typeof body.platform === "string" ? body.platform : undefined,
      architecture: typeof body.architecture === "string" ? body.architecture : undefined,
      labels: Array.isArray(body.labels) ? body.labels.filter(l => typeof l === "string") : undefined,
      capabilities: Array.isArray(body.capabilities) ? body.capabilities.filter(c => typeof c === "string") : undefined,
      metadata: typeof body.metadata === "object" && body.metadata !== null && !Array.isArray(body.metadata) 
        ? (body.metadata as Record<string, unknown>) 
        : undefined,
      activeRuns: typeof body.activeRuns === "number" ? body.activeRuns : undefined,
      maxConcurrentRuns: typeof body.maxConcurrentRuns === "number" ? body.maxConcurrentRuns : undefined,
    };
    await runnerService.registerRunner(runnerId, info);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

runnersRouter.get("/api/runners", async (_req, res, next) => {
  try {
    const runners = await runnerService.listRunners();
    res.status(200).json({ runners });
  } catch (err) {
    next(err);
  }
});

runnersRouter.get("/internal/runners/:id/health", requireInternalApiKey, async (req, res, next) => {
  try {
    const runnerId = req.params.id as string;
    const health = await runnerService.getRunnerHealth(runnerId);
    if (!health) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    res.status(200).json(health);
  } catch (err) {
    next(err);
  }
});

runnersRouter.put("/api/runners/:id/drain", async (req, res, next) => {
  try {
    const runnerId = req.params.id as string;
    const success = await runnerService.drainRunner(runnerId);
    if (!success) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    res.status(200).json({ success: true });
  } catch (err) {
    next(err);
  }
});
