import { describe, expect, it } from "vitest";
import { parseAnsiLine } from "./LogViewer";

describe("LogViewer parseAnsiLine helper", () => {
  it("parses plain text without ANSI codes", () => {
    const segments = parseAnsiLine("Hello World");
    expect(segments).toEqual([{ text: "Hello World", className: "" }]);
  });

  it("parses ANSI color codes for success, error, and reset", () => {
    const line = "[build] \u001b[32mSUCCESS\u001b[0m Done";
    const segments = parseAnsiLine(line);

    expect(segments).toEqual([
      { text: "[build] ", className: "" },
      { text: "SUCCESS", className: "text-emerald-400 font-semibold" },
      { text: " Done", className: "" },
    ]);
  });

  it("parses ANSI red errors and bold text", () => {
    const line = "\u001b[1m\u001b[31mERROR:\u001b[0m build failed";
    const segments = parseAnsiLine(line);

    expect(segments).toEqual([
      { text: "ERROR:", className: "text-rose-400 font-semibold font-bold" },
      { text: " build failed", className: "" },
    ]);
  });
});
