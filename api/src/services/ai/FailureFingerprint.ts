import crypto from "crypto";

export class FailureFingerprint {
  static compute(stageName: string, exitCode: number | undefined, tailLogs: string | undefined): string {
    const normalizedLogs = this.normalizeLogs(tailLogs || "");
    const payload = `${stageName}|${exitCode ?? "N/A"}|${normalizedLogs}`;
    return crypto.createHash("sha256").update(payload).digest("hex");
  }

  static normalizeLogs(logs: string): string {
    if (!logs) return "";
    
    let normalized = logs;
    // Remove timestamps (e.g., ISO dates, syslog timestamps)
    normalized = normalized.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?/gi, "");
    normalized = normalized.replace(/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2}\s+\d{2}:\d{2}:\d{2}\b/gi, "");
    
    // Remove UUIDs
    normalized = normalized.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "");
    
    // Remove typical hex hashes (commit shas, object ids)
    normalized = normalized.replace(/\b[0-9a-f]{40}\b/gi, ""); // git sha1
    normalized = normalized.replace(/\b[0-9a-f]{64}\b/gi, ""); // sha256
    
    // Trim and condense whitespace
    normalized = normalized.replace(/\s+/g, " ").trim();
    
    return normalized;
  }
}
