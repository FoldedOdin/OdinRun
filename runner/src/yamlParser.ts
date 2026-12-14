/**
 * Parses and validates `.odinrun.yml` / `.pipelineos.yml` contents against the shared schema
 * with line-accurate YAML error reporting.
 */
import * as yaml from "yaml";
import { parseAndValidatePipelineYaml, SchemaValidationError } from "@odinrun/shared";
import type { PipelineDefinition } from "./types.js";

export { SchemaValidationError };

export function parsePipelineYaml(raw: string): PipelineDefinition {
  return parseAndValidatePipelineYaml(raw, yaml);
}
