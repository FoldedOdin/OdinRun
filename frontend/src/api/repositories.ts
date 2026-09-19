export interface PipelineDTO {
  pipelineId: string;
  refSha: string;
  updatedAt: string;
}

export async function getRepositories(): Promise<PipelineDTO[]> {
  const res = await fetch("/api/pipelines");
  if (!res.ok) {
    throw new Error(`Failed to fetch repositories: ${res.statusText}`);
  }
  return res.json();
}

export async function connectRepository(pipelineId: string, webhookUrl: string, autoConfigureWebhook: boolean = false): Promise<PipelineDTO> {
  const res = await fetch("/api/pipelines", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ pipelineId, webhookUrl, autoConfigureWebhook }),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.error || `Failed to connect repository: ${res.statusText}`);
  }
  return res.json();
}

export async function disconnectRepository(pipelineId: string): Promise<void> {
  const res = await fetch(`/api/pipelines/${encodeURIComponent(pipelineId)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    throw new Error(`Failed to disconnect repository: ${res.statusText}`);
  }
}

export async function triggerRepositoryRun(pipelineId: string): Promise<any> {
  const res = await fetch(`/api/pipelines/${encodeURIComponent(pipelineId)}/trigger`, {
    method: "POST",
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.error || `Failed to trigger run: ${res.statusText}`);
  }
  return res.json();
}
