export interface PipelineSecretDTO {
  pipelineId: string;
  key: string;
  value?: string;
  createdAt?: string;
}

export interface IPipelineSecretRepository {
  getSecrets(pipelineId: string): Promise<PipelineSecretDTO[]>;
  getSecret(pipelineId: string, key: string): Promise<PipelineSecretDTO | null>;
  setSecret(pipelineId: string, key: string, value: string): Promise<void>;
  deleteSecret(pipelineId: string, key: string): Promise<boolean>;
}
