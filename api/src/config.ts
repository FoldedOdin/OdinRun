import type { Logger } from "pino";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.trim() === "") {
    throw new Error(`${name} is required`);
  }
  return value.trim();
}

function looksLikePlaceholder(value: string): boolean {
  return (
    value.startsWith("CHANGE_ME") ||
    value === "same_as_above" ||
    value === "random_string_here" ||
    value === "your_webhook_secret_here"
  );
}

function optionalEnv(name: string): string | null {
  const value = process.env[name];
  if (value === undefined) return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

export function validateApiConfig(logger: Logger): void {
  const portRaw = optionalEnv("PORT") ?? "3001";
  const port = Number(portRaw);
  if (!Number.isFinite(port) || port <= 0 || port > 65535) {
    throw new Error("PORT must be a valid TCP port number");
  }

  const provider = optionalEnv("PERSISTENCE_TYPE") ?? "sqlite";
  process.env.PERSISTENCE_TYPE = provider;

  if (provider === "mongodb") {
    requiredEnv("MONGODB_URI");
  }

  // REDIS_URL is no longer required for simple deployments
  // If not provided, InMemoryJobQueue will be used.

  const internalKey = optionalEnv("INTERNAL_API_KEY") ?? "development-default-key";
  process.env.INTERNAL_API_KEY = internalKey;

  const webhookSecret = optionalEnv("GITHUB_WEBHOOK_SECRET") ?? "development-webhook-secret";
  process.env.GITHUB_WEBHOOK_SECRET = webhookSecret;

  // GitHub App is optional in dev, but if any field is set, require all.
  const appId = optionalEnv("GITHUB_APP_ID");
  const privateKey = optionalEnv("GITHUB_APP_PRIVATE_KEY");
  const installationId = optionalEnv("GITHUB_APP_INSTALLATION_ID");
  const anyGithubApp = appId !== null || privateKey !== null || installationId !== null;
  if (anyGithubApp && (!appId || !privateKey || !installationId)) {
    throw new Error(
      "GitHub App config incomplete: set GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY, and GITHUB_APP_INSTALLATION_ID",
    );
  }

  logger.info({ githubAppConfigured: anyGithubApp, persistence: provider }, "api config validated");
}
