import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it, expect, afterEach } from "vitest";
import { RunLogRingBuffer } from "./logRingBuffer.js";

describe("RunLogRingBuffer", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("tracks monotonic byte offsets and supports mid-chunk replay via getSince", () => {
    const buf = new RunLogRingBuffer();
    const e1 = buf.append("run-1", { type: "log", chunk: "hello " }, "hello ");
    const e2 = buf.append("run-1", { type: "log", chunk: "world\n" }, "world\n");

    expect(e1.offset).toBe(0);
    expect(e1.nextOffset).toBe(6);
    expect(e2.offset).toBe(6);
    expect(e2.nextOffset).toBe(12);
    expect(buf.getCurrentOffset("run-1")).toBe(12);

    const fromZero = buf.getSince("run-1", 0);
    expect(fromZero).toHaveLength(2);

    const fromExact = buf.getSince("run-1", 6);
    expect(fromExact).toHaveLength(1);
    expect(fromExact[0]?.event.chunk).toBe("world\n");

    const fromMid = buf.getSince("run-1", 3);
    expect(fromMid).toHaveLength(2);
    expect(fromMid[0]?.event.chunk).toBe("lo ");
    expect(fromMid[0]?.offset).toBe(3);
    expect(fromMid[1]?.event.chunk).toBe("world\n");
  });

  it("persists and reloads chunks from append-only disk file in Simple Mode", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "odinrun-ring-"));
    tempDirs.push(dir);

    const writer = new RunLogRingBuffer({ persistDir: dir });
    writer.append("run-disk-1", { type: "log", chunk: "alpha\n" }, "alpha\n");
    writer.append("run-disk-1", { type: "log", chunk: "beta\n" }, "beta\n");

    // Simulate API restart with a fresh RunLogRingBuffer pointing at same dir
    const reader = new RunLogRingBuffer({ persistDir: dir });
    const replayed = reader.getSince("run-disk-1", 6);
    expect(replayed).toHaveLength(1);
    expect(replayed[0]?.event.chunk).toBe("beta\n");
  });
});
