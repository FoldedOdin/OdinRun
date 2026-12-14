import { describe, it, expect } from "vitest";
import { stripAnsi, preprocessLogsForDiagnosis } from "./LogPreprocessor.js";

describe("LogPreprocessor", () => {
  it("strips ANSI escape sequences cleanly", () => {
    const raw = "\u001b[31mError: something broke\u001b[0m\n\u001b[1;32mOK\u001b[0m";
    expect(stripAnsi(raw)).toBe("Error: something broke\nOK");
  });

  it("extracts earlier error/FATAL blocks and slices final ~150 lines within context budget", () => {
    const lines: string[] = [];
    lines.push("step 1 starting");
    lines.push("\u001b[31mFATAL: database migration failed at line 42\u001b[0m");
    lines.push("stack trace detail");
    for (let i = 0; i < 300; i += 1) {
      lines.push(`verbose build output line ${i}`);
    }
    lines.push("npm ERR! code ELIFECYCLE");
    lines.push("Process exited with exit code 1");

    const result = preprocessLogsForDiagnosis(lines.join("\n"), {
      tailLines: 150,
      maxChars: 8000,
      stageName: "migrate",
      exitCode: 1,
    });

    expect(result.truncated).toBe(true);
    expect(result.errorBlocks.length).toBeGreaterThan(0);
    expect(result.processedLogs).toContain("FATAL: database migration failed at line 42");
    expect(result.processedLogs).toContain("npm ERR! code ELIFECYCLE");
    expect(result.processedLogs).toContain("stage=migrate exit_code=1");
    expect(result.processedLogs).not.toContain("\u001b[31m");
    expect(result.processedLogs.length).toBeLessThanOrEqual(8000);
  });
});
