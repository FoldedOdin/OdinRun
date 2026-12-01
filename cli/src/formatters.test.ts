import { describe, it, expect } from "vitest";
import { formatBytes, formatDuration } from "./formatters.js";

describe("formatters", () => {
  it("formats durations cleanly", () => {
    expect(formatDuration(null)).toBe("-");
    expect(formatDuration(450)).toBe("450ms");
    expect(formatDuration(3200)).toBe("3.2s");
    expect(formatDuration(125000)).toBe("2m 5s");
  });

  it("formats byte sizes cleanly", () => {
    expect(formatBytes(null)).toBe("-");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB");
  });
});
