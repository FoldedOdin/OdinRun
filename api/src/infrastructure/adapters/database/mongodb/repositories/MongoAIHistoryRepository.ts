import type { IAIHistoryRepository } from "../../../../../domain/interfaces/database/IAIHistoryRepository.js";
import type { AIHistoryRecordDTO } from "../../../../../domain/dto/index.js";

export class MongoAIHistoryRepository implements IAIHistoryRepository {
  async findById(_id: string): Promise<AIHistoryRecordDTO | null> {
    throw new Error("Not implemented");
  }

  async findByRunAndStage(_runId: string, _stageName: string): Promise<AIHistoryRecordDTO[]> {
    throw new Error("Not implemented");
  }

  async create(_record: AIHistoryRecordDTO): Promise<void> {
    throw new Error("Not implemented");
  }

  async findByPipelineAndStage(_pipelineId: string, _stageName: string): Promise<AIHistoryRecordDTO[]> {
    throw new Error("Mongo persistence not fully implemented.");
  }

  async findByFingerprint(_pipelineId: string, _fingerprint: string): Promise<AIHistoryRecordDTO[]> {
    throw new Error("Mongo persistence not fully implemented.");
  }

  async findRecent(_limit: number, _offset: number, _pipelineId?: string): Promise<AIHistoryRecordDTO[]> {
    throw new Error("Mongo persistence not fully implemented.");
  }

  async updateExecutionStatus(
    _id: string,
    _isExecuted: boolean,
    _isSuccessful?: boolean,
  ): Promise<boolean> {
    throw new Error("Not implemented");
  }
}
