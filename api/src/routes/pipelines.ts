import { Router } from "express";
import { container } from "../bootstrap/index.js";
import { requireAuth } from "../middleware/auth.js";
import { githubService } from "../services/githubService.js";

export const pipelinesRouter = Router();

pipelinesRouter.use(requireAuth);

pipelinesRouter.get("/", async (_req, res, next) => {
  try {
    const pipelines = await container.persistence.pipelineRepository.findAll();
    res.json(pipelines);
  } catch (err) {
    next(err);
  }
});

pipelinesRouter.post("/", async (req, res, next) => {
  try {
    const body = req.body as Record<string, unknown>;
    let pipelineId = typeof body.pipelineId === "string" ? body.pipelineId.trim() : "";
    const webhookUrl = body.webhookUrl;

    if (!pipelineId) {
      return res.status(400).json({ error: "pipelineId is required (e.g. owner/repo)" });
    }

    // Sanitize if it's a URL or ends with .git
    if (pipelineId.startsWith("http")) {
      try {
        const url = new URL(pipelineId);
        let path = url.pathname.replace(/^\/+/, "");
        if (path.endsWith(".git")) path = path.slice(0, -4);
        pipelineId = path;
      } catch (_e) {
        // ignore
      }
    } else if (pipelineId.endsWith(".git")) {
      pipelineId = pipelineId.slice(0, -4);
    }
    if (typeof webhookUrl !== "string" || webhookUrl === "") {
      return res.status(400).json({ error: "webhookUrl is required" });
    }

    // Try to fetch pipeline config from default branch (assuming HEAD or main)
    const rawYaml = await githubService.fetchPipelineYaml(pipelineId, "HEAD") || 
      `# Placeholder for ${pipelineId}\nsteps:\n  - name: Placeholder\n    run: echo "No .odinrun.yml or .pipelineos.yml found"`;

    let warning: string | undefined;

    // Only configure webhook if explicitly requested by user
    if (body.autoConfigureWebhook === true) {
      const secret = process.env.GITHUB_WEBHOOK_SECRET;
      const success = await githubService.createWebhook(pipelineId, webhookUrl, secret);
      if (!success) {
        warning = "Repository connected, but webhook could not be auto-configured. You may need to add a GitHub Token in Settings or configure the webhook manually.";
      }
    }

    // Upsert into DB
    const pipeline = await container.persistence.pipelineRepository.upsertSummaryStats(pipelineId, "HEAD", rawYaml);

    res.status(201).json({ ...pipeline, warning });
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
    const body =
      typeof req.body === "object" && req.body !== null
        ? (req.body as Record<string, unknown>)
        : {};
    const branch =
      typeof body.branch === "string" && body.branch.trim() !== ""
        ? body.branch.trim()
        : "manual-trigger";
    const providedSha =
      typeof body.commitSha === "string" && body.commitSha.trim() !== ""
        ? body.commitSha.trim()
        : null;
    const providedYaml =
      typeof body.rawYaml === "string" && body.rawYaml.trim() !== "" ? body.rawYaml : null;

    // Fetch latest commit unless explicitly supplied by CLI
    const commitSha = providedSha ?? (await githubService.fetchLatestCommit(pipelineId));
    if (!commitSha) {
      return res.status(400).json({ error: "Failed to fetch latest commit from GitHub" });
    }

    // Fetch pipeline yaml (.odinrun.yml or .pipelineos.yml) unless explicitly supplied
    const rawYaml = providedYaml ?? (await githubService.fetchPipelineYaml(pipelineId, commitSha));
    if (rawYaml) {
      await container.persistence.pipelineRepository.upsertSummaryStats(
        pipelineId,
        commitSha,
        rawYaml,
      );
    }

    // Queue the run
    const run = await container.persistence.runRepository.create({
      pipelineId,
      commitSha,
      branch,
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

pipelinesRouter.get("/:id/secrets", async (req, res, next) => {
  try {
    const pipelineId = decodeURIComponent(req.params.id);
    const secrets = await container.persistence.pipelineSecretRepository.getSecrets(pipelineId);
    // Return only keys or redacted values for security
    const redactedSecrets = secrets.map(s => ({ key: s.key, value: "***", createdAt: s.createdAt }));
    res.json(redactedSecrets);
  } catch (err) {
    next(err);
  }
});

pipelinesRouter.put("/:id/secrets", async (req, res, next) => {
  try {
    const pipelineId = decodeURIComponent(req.params.id);
    const body = req.body as Record<string, string>;
    for (const [key, value] of Object.entries(body)) {
      if (typeof value === "string") {
        await container.persistence.pipelineSecretRepository.setSecret(pipelineId, key, value);
      }
    }
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

pipelinesRouter.delete("/:id/secrets/:key", async (req, res, next) => {
  try {
    const pipelineId = decodeURIComponent(req.params.id);
    const key = req.params.key;
    const deleted = await container.persistence.pipelineSecretRepository.deleteSecret(pipelineId, key);
    if (deleted) {
      res.status(204).send();
    } else {
      res.status(404).json({ error: "secret not found" });
    }
  } catch (err) {
    next(err);
  }
});
