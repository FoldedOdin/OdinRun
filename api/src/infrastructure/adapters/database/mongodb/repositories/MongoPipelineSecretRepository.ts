import type { Collection, Db } from "mongodb";
import type { IPipelineSecretRepository, PipelineSecretDTO } from "../../../../../domain/index.js";

interface MongoPipelineSecret {
  pipeline_id: string;
  key: string;
  value: string;
  created_at: Date;
}

export class MongoPipelineSecretRepository implements IPipelineSecretRepository {
  private collection: Collection<MongoPipelineSecret>;

  constructor(db: Db) {
    this.collection = db.collection<MongoPipelineSecret>("pipeline_secrets");
    // Create compound index for pipeline_id + key
    this.collection.createIndex({ pipeline_id: 1, key: 1 }, { unique: true }).catch(() => {});
  }

  async getSecrets(pipelineId: string): Promise<PipelineSecretDTO[]> {
    const docs = await this.collection.find({ pipeline_id: pipelineId }).toArray();
    return docs.map((doc) => ({
      pipelineId: doc.pipeline_id,
      key: doc.key,
      value: doc.value,
      createdAt: doc.created_at.toISOString(),
    }));
  }

  async getSecret(pipelineId: string, key: string): Promise<PipelineSecretDTO | null> {
    const doc = await this.collection.findOne({ pipeline_id: pipelineId, key });
    if (!doc) return null;
    return {
      pipelineId: doc.pipeline_id,
      key: doc.key,
      value: doc.value,
      createdAt: doc.created_at.toISOString(),
    };
  }

  async setSecret(pipelineId: string, key: string, value: string): Promise<void> {
    await this.collection.updateOne(
      { pipeline_id: pipelineId, key },
      {
        $set: {
          pipeline_id: pipelineId,
          key,
          value,
          created_at: new Date(),
        },
      },
      { upsert: true }
    );
  }

  async deleteSecret(pipelineId: string, key: string): Promise<boolean> {
    const result = await this.collection.deleteOne({ pipeline_id: pipelineId, key });
    return result.deletedCount > 0;
  }
}
