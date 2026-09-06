import { createWriteStream, createReadStream } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import type { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { BaseLocalFileSystemStorage } from "./BaseLocalFileSystemStorage.js";
import type { ICacheStorageAdapter } from "../../../../domain/interfaces/storage/ICacheStorageAdapter.js";

export class LocalCacheStorageAdapter
  extends BaseLocalFileSystemStorage
  implements ICacheStorageAdapter
{
  constructor(basePath: string) {
    super(basePath);
  }

  protected getCachePath(key: string): string {
    return path.join(this.basePath, `${key}.tar.gz`);
  }

  async uploadCache(key: string, stream: Readable): Promise<void> {
    const filePath = this.getCachePath(key);
    await this.ensureDirectoryForFile(filePath);

    const writeStream = createWriteStream(filePath);
    await pipeline(stream, writeStream);
  }

  async getCacheStream(key: string): Promise<Readable> {
    const filePath = this.getCachePath(key);

    try {
      await fs.access(filePath);
    } catch {
      throw new Error(`Cache not found: ${filePath}`);
    }

    return createReadStream(filePath);
  }
}
