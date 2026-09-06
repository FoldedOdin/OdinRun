const API_BASE = "/api";

export interface PipelineSecretDTO {
  key: string;
  value: string;
  createdAt: string;
}

export async function getPipelineSecrets(pipelineId: string): Promise<PipelineSecretDTO[]> {
  const res = await fetch(`${API_BASE}/pipelines/${encodeURIComponent(pipelineId)}/secrets`);
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "Failed to fetch secrets");
  }
  return res.json();
}

export async function addPipelineSecret(pipelineId: string, key: string, value: string): Promise<void> {
  const res = await fetch(`${API_BASE}/pipelines/${encodeURIComponent(pipelineId)}/secrets`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ [key]: value }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "Failed to add secret");
  }
}

export async function deletePipelineSecret(pipelineId: string, key: string): Promise<void> {
  const res = await fetch(`${API_BASE}/pipelines/${encodeURIComponent(pipelineId)}/secrets/${encodeURIComponent(key)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "Failed to delete secret");
  }
}
