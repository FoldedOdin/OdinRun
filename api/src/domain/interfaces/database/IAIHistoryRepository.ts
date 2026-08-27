import type { AIHistoryRecordDTO } from "../../dto/index.js";

export interface IAIHistoryRepository {
  findById(id: string): Promise<AIHistoryRecordDTO | null>;
  findByRunAndStage(runId: string, stageName: string): Promise<AIHistoryRecordDTO[]>;
  create(record: AIHistoryRecordDTO): Promise<void>;
  findByPipelineAndStage(pipelineId: string, stageName: string): Promise<AIHistoryRecordDTO[]>;
  findByFingerprint(pipelineId: string, fingerprint: string): Promise<AIHistoryRecordDTO[]>;
  findRecent(limit: number, offset: number, pipelineId?: string): Promise<AIHistoryRecordDTO[]>;
  updateExecutionStatus(id: string, isExecuted: boolean, isSuccessful?: boolean): Promise<boolean>;
}
