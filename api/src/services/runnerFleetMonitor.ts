import type { Logger } from "pino";
import { container } from "../bootstrap/index.js";
import { observabilityService } from "./observabilityService.js";

function minutesToMs(minutes: number): number {
  return minutes * 60 * 1000;
}

export async function getRunnerFleetStatus(): Promise<{ activeRunners: number }> {
  const allRunners = await container.persistence.runnerRegistrationRepository.findAll();
  const staleBefore = new Date(Date.now() - minutesToMs(3));
  let activeRunners = 0;
  for (const runner of allRunners) {
    if (runner.status === "online" && runner.lastHeartbeatAt >= staleBefore) {
      activeRunners++;
    }
  }
  return { activeRunners };
}

export function startRunnerFleetMonitor(logger: Logger): { stop: () => void } {
  const checkEveryMs = minutesToMs(1);
  const staleAfterMs = minutesToMs(3);

  const tick = async (): Promise<void> => {
    const allRunners = await container.persistence.runnerRegistrationRepository.findAll();
    const staleBefore = new Date(Date.now() - staleAfterMs);

    for (const runner of allRunners) {
      if (runner.status === "online" && runner.lastHeartbeatAt < staleBefore) {
        await container.persistence.runnerRegistrationRepository.registerOrHeartbeat({
          runnerId: runner.runnerId,
          status: "offline",
        });
        observabilityService.ingestBatch([
          {
            type: "RunnerOffline",
            source: "api",
            payload: { runnerId: runner.runnerId },
          },
        ]);
        logger.warn(
          { runnerId: runner.runnerId, eventName: "runner_marked_offline" },
          "marked stale runner as offline",
        );
      }
    }
  };

  const interval = setInterval(() => {
    void tick().catch((err: unknown) => {
      logger.error({ err }, "runner fleet monitor tick failed");
    });
  }, checkEveryMs);

  logger.info({ checkEveryMs, staleAfterMs }, "runner fleet monitor enabled");

  return {
    stop: () => {
      clearInterval(interval);
    },
  };
}
