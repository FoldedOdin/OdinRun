import { s, type SchemaType } from "./schema.js";

export interface TriggerPipelinePayload {
  branch?: string;
  commitSha?: string;
  rawYaml?: string;
}

export const TriggerPipelinePayloadSchema: SchemaType<TriggerPipelinePayload> = s.object({
  branch: s.string().trim().optional(),
  commitSha: s.string().trim().optional(),
  rawYaml: s.string().optional(),
});

export interface CreatePipelinePayload {
  pipelineId: string;
  webhookUrl: string;
  autoConfigureWebhook?: boolean;
}

export const CreatePipelinePayloadSchema: SchemaType<CreatePipelinePayload> = s.object({
  pipelineId: s.string().trim().nonempty(),
  webhookUrl: s.string().trim().nonempty(),
  autoConfigureWebhook: s.boolean().optional(),
});
