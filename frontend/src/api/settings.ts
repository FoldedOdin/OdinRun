export interface SettingsPayload {
  PIPELINEOS_AI_PROVIDER?: string;
  OPENAI_API_KEY?: string;
  OPENAI_API_URL?: string;
  OPENAI_API_MODEL?: string;
  OLLAMA_API_URL?: string;
  OLLAMA_API_MODEL?: string;
  github_pat?: string;
  pollingInterval?: number;
}

export async function getSettings(): Promise<SettingsPayload> {
  const res = await fetch("/api/settings");
  if (!res.ok) {
    throw new Error(`Failed to fetch settings: ${res.statusText}`);
  }
  return res.json();
}

export async function updateSettings(settings: SettingsPayload): Promise<void> {
  const res = await fetch("/api/settings", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(settings),
  });
  if (!res.ok) {
    throw new Error(`Failed to update settings: ${res.statusText}`);
  }
}
