import { container } from "../bootstrap/index.js";
import { githubService } from "./githubService.js";
import type { Logger } from "pino";

export class PollingWorker {
  private timer: NodeJS.Timeout | null = null;
  private isRunning = false;
  private logger: Logger;

  constructor(logger: Logger) {
    this.logger = logger.child({ service: "PollingWorker" });
  }

  public async start() {
    if (this.timer) return;
    
    // Read interval from settings, default to 40 seconds
    const settings = await container.persistence.settingsRepository.getAll();
    const intervalSec = typeof settings.pollingInterval === "number" ? settings.pollingInterval : 40;
    
    this.logger.info(`Starting polling worker with interval ${intervalSec}s`);
    
    // Run immediately once
    void this.poll();

    this.timer = setInterval(() => {
      void this.poll();
    }, intervalSec * 1000);
  }

  public stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
      this.logger.info("Stopped polling worker");
    }
  }

  private async poll() {
    if (this.isRunning) return;
    this.isRunning = true;

    try {
      // Check if we have a PAT, if not, skip polling
      const pat = await githubService.getPat();
      if (!pat) {
        return;
      }

      const pipelines = await container.persistence.pipelineRepository.findAll();
      for (const pipeline of pipelines) {
        try {
          const latestCommit = await githubService.fetchLatestCommit(pipeline.pipelineId);
          if (!latestCommit) continue;

          // Check if this commit has already been run or is queued
          const existingRuns = await container.persistence.runRepository.findByPipeline(pipeline.pipelineId, 1);
          const lastRun = existingRuns.length > 0 ? existingRuns[0] : null;

          if (lastRun?.commitSha !== latestCommit) {
            this.logger.info({ pipelineId: pipeline.pipelineId, commit: latestCommit }, "New commit detected, triggering run");
            
            // Fetch pipeline yaml (.odinrun.yml or .pipelineos.yml)
            const rawYaml = await githubService.fetchPipelineYaml(pipeline.pipelineId, latestCommit);
            if (rawYaml) {
              await container.persistence.pipelineRepository.upsertSummaryStats(pipeline.pipelineId, latestCommit, rawYaml);
            }

            // Queue the run
            await container.persistence.runRepository.create({
              pipelineId: pipeline.pipelineId,
              commitSha: latestCommit,
              branch: "polling-trigger", // Typically we'd fetch branch name, but for now this identifies the source
              triggeredBy: "polling",
              event: "push",
              status: "queued",
              stages: [],
            });
          }
        } catch (err) {
          this.logger.warn({ err, pipelineId: pipeline.pipelineId }, "Failed to poll pipeline");
        }
      }
    } catch (err) {
      this.logger.error({ err }, "Error during polling cycle");
    } finally {
      this.isRunning = false;
    }
  }
}
