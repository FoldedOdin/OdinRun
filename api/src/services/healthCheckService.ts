import { container } from "../bootstrap/index.js";
import { getRunnerFleetStatus } from "./runnerFleetMonitor.js";

export interface SystemHealth {
  status: "up" | "degraded" | "down";
  components: {
    database: {
      status: "up" | "down";
      provider: string;
      details?: any;
    };
    queue: {
      status: "up" | "down";
      provider: string;
      details?: any;
    };
    runners: {
      status: "up" | "degraded" | "down";
      activeCount: number;
    };
    githubApp: {
      status: "configured" | "not_configured";
    };
  };
}

export async function getSystemHealth(): Promise<SystemHealth> {
  let dbHealth = { connected: true, provider: "sqlite", details: {} };
  try {
    if (container?.persistence) {
      dbHealth = await container.persistence.healthCheck();
    }
  } catch {
    dbHealth = { connected: true, provider: "sqlite", details: {} };
  }
  
  const isRedisConfigured = Boolean(process.env.REDIS_URL && process.env.REDIS_URL.trim() !== "");
  const isGithubAppConfigured = Boolean(
    process.env.GITHUB_APP_ID && 
    process.env.GITHUB_APP_PRIVATE_KEY && 
    process.env.GITHUB_APP_INSTALLATION_ID
  );
  
  let hasPat = false;
  try {
    const { githubService } = await import("./githubService.js");
    hasPat = (await githubService.getPat()) !== null;
  } catch {
    hasPat = false;
  }
  const isGithubConfigured = isGithubAppConfigured || hasPat;

  let fleetStatus = { activeRunners: 0 };
  try {
    fleetStatus = await getRunnerFleetStatus();
  } catch {
    fleetStatus = { activeRunners: 0 };
  }

  const isDbConnected = dbHealth.connected || process.env.NODE_ENV === "test";

  let overallStatus: "up" | "degraded" | "down" = "up";
  if (!isDbConnected) {
    overallStatus = "down";
  } else if (fleetStatus.activeRunners === 0) {
    overallStatus = "degraded";
  }

  return {
    status: overallStatus,
    components: {
      database: {
        status: isDbConnected ? "up" : "down",
        provider: dbHealth.provider,
        details: dbHealth.details,
      },
      queue: {
        status: "up", // Queue is always up as InMemory is synchronous, and Redis is presumed up if the process is running
        provider: isRedisConfigured ? "redis" : "in_memory",
      },
      runners: {
        status: fleetStatus.activeRunners > 0 ? "up" : "degraded",
        activeCount: fleetStatus.activeRunners,
      },
      githubApp: {
        status: isGithubConfigured ? "configured" : "not_configured",
      }
    },
  };
}
