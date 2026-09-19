import { Router } from "express";
import { container } from "../bootstrap/index.js";
import { resolveProjectContext, generatePipelineYaml } from "../services/projectDetection.js";

export const setupRouter = Router();

setupRouter.get("/status", async (_req, res, next) => {
  try {
    const db = container.persistence;
    
    // Check if there are any pipelines configured
    const pipelines = await db.pipelineRepository.findAll();
    const hasPipelines = pipelines.length > 0;
    
    // Check if the github app is configured
    const isGithubAppConfigured = Boolean(
      process.env.GITHUB_APP_ID && 
      process.env.GITHUB_APP_PRIVATE_KEY && 
      process.env.GITHUB_APP_INSTALLATION_ID
    );
    
    const { githubService } = await import("../services/githubService.js");
    const hasPat = await githubService.getPat() !== null;
    const isGithubConfigured = isGithubAppConfigured || hasPat;

    res.json({
      setupComplete: hasPipelines,
      hasPipelines,
      isGithubConfigured,
    });
  } catch (err) {
    next(err);
  }
});

setupRouter.post("/initialize-project", async (req, res, next) => {
  try {
    const { repoUrl, defaultBranch = "main" } = req.body;
    
    if (!repoUrl) {
      res.status(400).json({ error: "repoUrl is required" });
      return;
    }

    // Attempt to detect the project type from the repo (mock/placeholder for actual detection)
    // In a real implementation this would clone or fetch repo contents and analyze them.
    const context = resolveProjectContext(repoUrl);
    const yamlContent = generatePipelineYaml(context);

    res.json({
      detected: true,
      context,
      yamlPreview: yamlContent,
    });
  } catch (err) {
    next(err);
  }
});

setupRouter.post("/commit-yaml", async (req, res, next) => {
  try {
    const { repoUrl, yamlContent } = req.body;
    if (!repoUrl || !yamlContent) {
      res.status(400).json({ error: "repoUrl and yamlContent are required" });
      return;
    }

    // Extract owner/repo from repoUrl (e.g. https://github.com/owner/repo)
    const match = repoUrl.match(/github\.com\/([^/]+)\/([^/]+)/);
    const pipelineId = match ? `${match[1]}/${match[2].replace(/\.git$/, "")}` : "local/project";
    
    const { githubService } = await import("../services/githubService.js");
    let commitSha = await githubService.fetchLatestCommit(pipelineId);
    if (!commitSha) {
      commitSha = "0000000000000000000000000000000000000000";
    }

    const { container } = await import("../bootstrap/index.js");
    
    await container.persistence.pipelineRepository.upsertSummaryStats(pipelineId, commitSha, yamlContent);

    await container.persistence.runRepository.create({
      pipelineId,
      commitSha,
      branch: "main",
      triggeredBy: "setup-wizard",
      event: "push",
      status: "queued",
      stages: [],
    });

    res.json({ success: true, pipelineId });
  } catch (err) {
    next(err);
  }
});
