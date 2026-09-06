import type { Readable } from "node:stream";

export interface ICacheStorageAdapter {
  uploadCache(key: string, stream: Readable): Promise<void>;
  getCacheStream(key: string): Promise<Readable>;
}
