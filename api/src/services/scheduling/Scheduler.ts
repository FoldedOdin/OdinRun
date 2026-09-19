import { randomUUID } from "node:crypto";
import type { IRunRepository } from "../../domain/interfaces/database/IRunRepository.js";
import type { RunnerRegistrationDTO, RunDTO } from "../../domain/index.js";
import { pino } from "pino";

const logger = pino({ name: "Scheduler" });

export class Scheduler {
  constructor(private runRepository: IRunRepository) {}

  /**
   * Evaluates queued runs and matches the oldest compatible run to the requesting runner.
   * A run is compatible if all its required labels are present on the runner.
   */
  async matchAndClaimNextRun(runner: RunnerRegistrationDTO): Promise<RunDTO | null> {
    const limit = 50;
    const queuedRuns = await this.runRepository.findQueuedRuns(limit);
    if (queuedRuns.length === 0) {
      return null;
    }

    const runnerLabels = runner.labels ?? [];

    for (const run of queuedRuns) {
      // Check if runner has all required labels (No required labels in RunDTO yet)
      const requiredLabels: string[] = [];
      const isCompatible = requiredLabels.every((label) => runnerLabels.includes(label));

      if (isCompatible) {
        // Attempt atomic claim
        const assignedAt = new Date().toISOString();
        const claimToken = randomUUID();
        const claimedRun = await this.runRepository.claimRun(run.id, runner.runnerId, assignedAt, claimToken);
        if (claimedRun) {
          logger.info({ runId: claimedRun.id, runnerId: runner.runnerId }, "Successfully scheduled run to runner");
          return claimedRun;
        } else {
          // Collision: another runner claimed it first, or it was deleted/cancelled.
          logger.debug({ runId: run.id, runnerId: runner.runnerId }, "Failed to claim run (collision)");
        }
      }
    }

    return null;
  }
}
