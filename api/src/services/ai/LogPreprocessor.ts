export interface LogPreprocessOptions {
  tailLines?: number;
  maxChars?: number;
  contextLines?: number;
  exitCode?: number;
  stageName?: string;
}

export interface LogPreprocessResult {
  processedLogs: string;
  errorBlocks: string[];
  truncated: boolean;
}

// Matches CSI (\x1b[...m / K / etc.) and OSC (\x1b]...BEL/ST) ANSI escape sequences
const ANSI_ESCAPE_RE =
  // eslint-disable-next-line no-control-regex
  /[\u001b\u009b][[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nqry=><~]/g;

const HIGH_SIGNAL_ERROR_RE =
  /(?:^|\s)(?:Error:|FATAL\b|CRITICAL\b|panic:|AssertionError|TypeError:|ReferenceError:|SyntaxError:|Unhandled|npm ERR!|ERR!|FAIL\b|FAILED\b|TS\d{4}:|ECONNREFUSED|ENOENT|EACCES|exit code\s+[1-9]\d*|returned non-zero|Segmentation fault|Killed\b)/i;

export function stripAnsi(input: string): string {
  if (!input) return input;
  return input.replace(ANSI_ESCAPE_RE, "");
}

export function preprocessLogsForDiagnosis(
  rawLogs: string,
  options: LogPreprocessOptions = {},
): LogPreprocessResult {
  const tailLines = options.tailLines ?? 150;
  const maxChars = options.maxChars ?? 10_000;
  const contextLines = options.contextLines ?? 2;

  const cleaned = stripAnsi(rawLogs || "");
  if (cleaned.trim() === "") {
    return { processedLogs: "", errorBlocks: [], truncated: false };
  }

  const lines = cleaned.split(/\r?\n/);
  const tailStart = Math.max(0, lines.length - tailLines);
  const errorBlocks: string[] = [];

  // Extract high-signal error blocks that occurred BEFORE the tail window
  const includedIndices = new Set<number>();
  for (let i = 0; i < tailStart; i += 1) {
    const line = lines[i] ?? "";
    if (!HIGH_SIGNAL_ERROR_RE.test(line)) continue;

    const start = Math.max(0, i - contextLines);
    const end = Math.min(tailStart - 1, i + contextLines);
    const blockLines: string[] = [];
    for (let j = start; j <= end; j += 1) {
      if (!includedIndices.has(j)) {
        includedIndices.add(j);
        blockLines.push(`${j + 1}: ${lines[j] ?? ""}`);
      }
    }
    if (blockLines.length > 0) {
      errorBlocks.push(blockLines.join("\n"));
    }
    if (errorBlocks.length >= 12) break;
  }

  const sections: string[] = [];
  if (options.stageName || options.exitCode !== undefined) {
    const metaParts: string[] = [];
    if (options.stageName) metaParts.push(`stage=${options.stageName}`);
    if (options.exitCode !== undefined) metaParts.push(`exit_code=${options.exitCode}`);
    sections.push(`[Failure Summary] ${metaParts.join(" ")}`);
  }

  if (errorBlocks.length > 0) {
    sections.push(`[Matched Error Blocks Before Tail]\n${errorBlocks.join("\n---\n")}`);
  }

  const tailSection = lines.slice(tailStart).join("\n");
  sections.push(
    errorBlocks.length > 0 || tailStart > 0
      ? `[Final ${Math.min(tailLines, lines.length)} Lines]\n${tailSection}`
      : tailSection,
  );

  let combined = sections.join("\n\n");
  let truncated = tailStart > 0;

  if (combined.length > maxChars) {
    truncated = true;
    // Keep failure summary + error blocks if small, and tail from the end within maxChars
    const header =
      errorBlocks.length > 0
        ? sections.slice(0, sections.length - 1).join("\n\n")
        : sections.length > 1
          ? sections[0]
          : "";
    const remainingBudget = Math.max(1000, maxChars - header.length - 32);
    const trimmedTail = tailSection.slice(-remainingBudget);
    combined = header
      ? `${header}\n\n[Truncated Log Tail]\n${trimmedTail}`
      : trimmedTail.slice(-maxChars);
  }

  return {
    processedLogs: combined,
    errorBlocks,
    truncated,
  };
}
