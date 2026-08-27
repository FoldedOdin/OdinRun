import { Router } from "express";
import { container } from "../bootstrap/index.js";
import { requireAuth } from "../middleware/auth.js";
import { githubService } from "../services/githubService.js";

export const pipelinesRouter = Router();

pipelinesRouter.use(requireAuth);

pipelinesRouter.get("/", async (req, res, next) => {
  try {
    const pipelines = await container.persistence.pipelineRepository.findAll();
    res.json(pipelines);
  } catch (err) {
    next(err);
  }
});

pipelinesRouter.post("/", async (req, res, next) => {
  try {
    const { pipelineId, webhookUrl } = req.body as Record<string, unknown>;

    if (typeof pipelineId !== "string" || pipelineId === "") {
      return res.status(400).json({ error: "pipelineId is required (e.g. owner/repo)" });
    }
    if (typeof webhookUrl !== "string" || webhookUrl === "") {
      return res.status(400).json({ error: "webhookUrl is required" });
    }

    // Try to fetch pipeline config from default branch (assuming HEAD or main)
    const rawYaml = await githubService.fetchFileContent(pipelineId, ".pipelineos.yml", "HEAD") || 
      `# Placeholder for ${pipelineId}\nsteps:\n  - name: Placeholder\n    run: echo "No .pipelineos.yml found"`;

    // Try to create webhook
    await githubService.createWebhook(pipelineId, webhookUrl);

    // Upsert into DB
    const pipeline = await container.persistence.pipelineRepository.upsertSummaryStats(pipelineId, "HEAD", rawYaml);

    res.status(201).json(pipeline);
  } catch (err) {
    next(err);
  }
});

pipelinesRouter.delete("/:id", async (req, res, next) => {
  try {
    const pipelineId = decodeURIComponent(req.params.id);
    const deleted = await container.persistence.pipelineRepository.delete(pipelineId);
    if (deleted) {
      res.status(204).send();
    } else {
      res.status(404).json({ error: "not found" });
    }
  } catch (err) {
    next(err);
  }
});

pipelinesRouter.post("/:id/trigger", async (req, res, next) => {
  try {
    const pipelineId = decodeURIComponent(req.params.id);
    
    // Fetch latest commit
    const commitSha = await githubService.fetchLatestCommit(pipelineId);
    if (!commitSha) {
      return res.status(400).json({ error: "Failed to fetch latest commit from GitHub" });
    }

    // Fetch .pipelineos.yml
    const rawYaml = await githubService.fetchFileContent(pipelineId, ".pipelineos.yml", commitSha);
    if (rawYaml) {
      await container.persistence.pipelineRepository.upsertSummaryStats(pipelineId, commitSha, rawYaml);
    }

    // Queue the run
    const run = await container.persistence.runRepository.create({
      pipelineId,
      commitSha,
      branch: "manual-trigger",
      triggeredBy: "user",
      event: "manual",
      status: "queued",
      stages: [],
    });

    res.status(201).json(run);
  } catch (err) {
    next(err);
  }
});
