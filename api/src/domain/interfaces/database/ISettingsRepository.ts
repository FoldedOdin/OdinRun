export interface ISettingsRepository {
  /**
   * Retrieves a setting by key.
   * @param key The setting key
   * @returns The parsed JSON value, or null if not found
   */
  get<T = unknown>(key: string): Promise<T | null>;

  /**
   * Sets a setting by key.
   * @param key The setting key
   * @param value The value to store (will be JSON stringified)
   */
  set<T = unknown>(key: string, value: T): Promise<void>;

  /**
   * Retrieves all settings.
   * @returns A map of all settings
   */
  getAll(): Promise<Record<string, unknown>>;
}
