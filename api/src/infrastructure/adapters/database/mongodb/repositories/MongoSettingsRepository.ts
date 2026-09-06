import type { ISettingsRepository } from "../../../../../domain/index.js";

export class MongoSettingsRepository implements ISettingsRepository {
  async get<T = unknown>(_key: string): Promise<T | null> {
    return null;
  }
  async set<T = unknown>(_key: string, _value: T): Promise<void> {}
  async getAll(): Promise<Record<string, unknown>> {
    return {};
  }
}
