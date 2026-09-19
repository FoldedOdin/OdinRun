import { Router } from "express";
import { diagnosisService } from "../services/diagnosisService.js";
import { runService } from "../services/runService.js";
import { handleSseStream } from "../ws/logStream.js";
import { AIEngine } from "../services/ai/AIEngine.js";
import { FailureContextBuilder } from "../services/remediation/FailureContextBuilder.js";
import { container } from "../bootstrap/index.js";

/**
 * Run listing and detail endpoints; handlers added when persistence layer is complete.
 */
export const runsRouter = Router();

runsRouter.get("/api/runs", async (req, res, next) => {
  try {
    const page = Number(req.query.page ?? "1");
    const limit = Number(req.query.limit ?? "20");
    const pipelineId = typeof req.query.pipelineId === "string" && req.query.pipelineId.trim() !== "" 
      ? req.query.pipelineId.trim() 
      : undefined;
    const data = await runService.listRuns({ page, limit, pipelineId });
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
});

runsRouter.get("/api/runs/:id", async (req, res, next) => {
  try {
    const run = await runService.getRunById(req.params.id);
    if (run === null) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    res.status(200).json(run);
  } catch (err) {
    next(err);
  }
});

/**
 * SSE live stream for a run. Browser clients subscribe with:
 *   const evtSrc = new EventSource('/api/runs/:id/stream');
 */
runsRouter.get("/api/runs/:id/stream", handleSseStream);

runsRouter.post("/api/runs/:id/replay", async (req, res, next) => {
  try {
    const body =
      typeof req.body === "object" && req.body !== null
        ? (req.body as Record<string, unknown>)
        : {};
    const triggeredBy = typeof body.triggeredBy === "string" ? body.triggeredBy : undefined;
    const replay = await runService.replayRun(req.params.id, { triggeredBy });
    if (replay === null) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    res.status(202).json(replay);
  } catch (err) {
    next(err);
  }
});

runsRouter.get("/api/runs/:id/stages/:stageName/logs", async (req, res, next) => {
  try {
    const logs = await runService.getStageLogs(req.params.id, req.params.stageName);
    if (logs === null) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    res.status(200).json({ logs });
  } catch (err) {
    next(err);
  }
});

runsRouter.get("/api/runs/:id/stages/:stageName/diagnosis", async (req, res, next) => {
  try {
    const result = await diagnosisService.diagnoseStage(req.params.id, req.params.stageName);
    if (result === null) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

runsRouter.get("/api/runs/:id/stages/:stageName/ai-diagnosis", async (req, res, next) => {
  try {
    const builder = new FailureContextBuilder(container.persistence, container.logStorage);
    // Since we don't know the exact stageError or exitCode from the URL, we pass undefined,
    // the builder fetches the stage anyway, but it won't have the explicit exitCode from the runner.
    // In a real scenario we'd fetch the stage from DB and extract the exitCode.
    const stage = await container.persistence.stageRepository.findStage(req.params.id, req.params.stageName);
    if (!stage) {
      res.status(404).json({ error: "not_found" });
      return;
    }

    // 1. Check if we already have an AI History record for this stage
    const history = await container.persistence.aiHistoryRepository.findByRunAndStage(req.params.id, req.params.stageName);
    if (history && history.length > 0) {
      // Return the most recent one
      res.status(200).json({
        diagnosis: history[0].diagnosis,
        recoveryDecision: history[0].recoveryDecision,
        provider: history[0].provider,
        model: history[0].model,
      });
      return;
    }

    // 2. Otherwise generate a new one
    const context = await builder.build(req.params.id, req.params.stageName, undefined, undefined);
    const engine = new AIEngine(container.persistence);
    const decision = await engine.process(context);
    
    // Fetch the newly created record to get diagnosis details
    const updatedHistory = await container.persistence.aiHistoryRepository.findByRunAndStage(req.params.id, req.params.stageName);
    if (updatedHistory && updatedHistory.length > 0) {
      res.status(200).json({
        diagnosis: updatedHistory[0].diagnosis,
        recoveryDecision: updatedHistory[0].recoveryDecision,
        provider: updatedHistory[0].provider,
        model: updatedHistory[0].model,
      });
      return;
    }

    res.status(200).json({ diagnosis: null, recoveryDecision: decision });
  } catch (err) {
    next(err);
  }
});

runsRouter.get("/api/runs/:id/artifacts", async (req, res, next) => {
  try {
    const artifacts = await container.persistence.artifactRepository.findByRunId(req.params.id);
    res.status(200).json(artifacts);
  } catch (err) {
    next(err);
  }
});

runsRouter.get("/api/artifacts/:artifactId/download", async (req, res, next) => {
  try {
    const artifact = await container.persistence.artifactRepository.findById(req.params.artifactId);
    if (!artifact) {
      res.status(404).json({ error: "not_found" });
      return;
    }

    const run = await container.persistence.runRepository.findById(artifact.runId);
    if (!run) {
      res.status(404).json({ error: "run_not_found" });
      return;
    }

    res.setHeader("Content-Type", artifact.contentType || "application/octet-stream");
    res.setHeader("Content-Disposition", `attachment; filename="${artifact.name}"`);

    const stream = await container.artifactStorage.getArtifactStream(
      run.pipelineId,
      run.id,
      artifact.stageName,
      artifact.name,
    );
    stream.pipe(res);
  } catch (err) {
    next(err);
  }
});
