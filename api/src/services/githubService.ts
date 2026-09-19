import { container } from "../bootstrap/index.js";

interface GithubWebhookConfig {
  url: string;
  content_type: "json" | "form";
  secret?: string;
  insecure_ssl?: string;
}

export const githubService = {
  async getPat(): Promise<string | null> {
    const settings = await container.persistence.settingsRepository.getAll();
    if (typeof settings.github_pat === "string" && settings.github_pat.trim() !== "") {
      return settings.github_pat.trim();
    }
    return null;
  },

  async createWebhook(repoFullName: string, webhookUrl: string, secret?: string): Promise<boolean> {
    const pat = await this.getPat();
    if (!pat) {
      console.warn("[githubService] No GitHub PAT configured, skipping webhook creation.");
      return false;
    }

    // List webhooks to check if it already exists
    const listRes = await fetch(`https://api.github.com/repos/${repoFullName}/hooks`, {
      headers: {
        Authorization: `Bearer ${pat}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
    });

    if (!listRes.ok) {
      console.error(`[githubService] Failed to list webhooks for ${repoFullName}: ${listRes.statusText}`);
      return false;
    }

    const hooks = await listRes.json() as { config: { url: string } }[];
    const exists = hooks.some((hook) => hook.config?.url === webhookUrl);
    if (exists) {
      console.log(`[githubService] Webhook for ${webhookUrl} already exists on ${repoFullName}.`);
      return true;
    }

    // Create webhook
    const createRes = await fetch(`https://api.github.com/repos/${repoFullName}/hooks`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${pat}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: "web",
        active: true,
        events: ["push", "pull_request"],
        config: {
          url: webhookUrl,
          content_type: "json",
          secret,
          insecure_ssl: "0",
        } as GithubWebhookConfig,
      }),
    });

    if (!createRes.ok) {
      const errorText = await createRes.text();
      console.error(`[githubService] Failed to create webhook for ${repoFullName}: ${createRes.statusText} - ${errorText}`);
      return false;
    }

    return true;
  },

  async fetchFileContent(repoFullName: string, path: string, ref: string): Promise<string | null> {
    const pat = await this.getPat();
    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    };
    if (pat) {
      headers.Authorization = `Bearer ${pat}`;
    }

    const url = `https://api.github.com/repos/${repoFullName}/contents/${path}?ref=${ref}`;
    const res = await fetch(url, { headers });

    if (!res.ok) {
      if (res.status === 404) {
        return null;
      }
      console.error(`[githubService] Failed to fetch file ${path} from ${repoFullName} at ${ref}: ${res.statusText}`);
      return null;
    }

    const data = await res.json() as { content?: string; encoding?: string };
    if (data.content && data.encoding === "base64") {
      return Buffer.from(data.content, "base64").toString("utf-8");
    }

    return null;
  },

  async fetchPipelineYaml(repoFullName: string, ref: string): Promise<string | null> {
    const candidates = [".odinrun.yml", ".odinrun.yaml", ".pipelineos.yml", ".pipelineos.yaml"];
    for (const candidate of candidates) {
      const content = await this.fetchFileContent(repoFullName, candidate, ref);
      if (content) {
        return content;
      }
    }
    return null;
  },

  async fetchLatestCommit(repoFullName: string): Promise<string | null> {
    const pat = await this.getPat();
    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    };
    if (pat) {
      headers.Authorization = `Bearer ${pat}`;
    }

    const url = `https://api.github.com/repos/${repoFullName}/commits`;
    const res = await fetch(url, { headers });

    if (!res.ok) {
      console.error(`[githubService] Failed to fetch commits for ${repoFullName}: ${res.statusText}`);
      return null;
    }

    const data = await res.json() as { sha: string }[];
    if (data && data.length > 0 && data[0].sha) {
      return data[0].sha;
    }

    return null;
  }
};
