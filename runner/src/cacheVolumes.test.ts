import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { buildCacheVolumeBinds } from "./stage-runner.js";

describe("buildCacheVolumeBinds", () => {
  const originalSetting = process.env.PERSISTENT_CACHE_VOLUMES;

  beforeEach(() => {
    delete process.env.PERSISTENT_CACHE_VOLUMES;
  });

  afterEach(() => {
    if (originalSetting === undefined) {
      delete process.env.PERSISTENT_CACHE_VOLUMES;
    } else {
      process.env.PERSISTENT_CACHE_VOLUMES = originalSetting;
    }
  });

  it("generates deterministic named cache volume binds scoped to repo + branch + key", () => {
    const mainBinds = buildCacheVolumeBinds("owner/repo", "main", {
      key: "npm-deps",
      paths: ["node_modules", ".npm"],
    });
    const mainBindsAgain = buildCacheVolumeBinds("owner/repo", "main", {
      key: "npm-deps",
      paths: ["node_modules", ".npm"],
    });
    const featBinds = buildCacheVolumeBinds("owner/repo", "feat/x", {
      key: "npm-deps",
      paths: ["node_modules", ".npm"],
    });

    expect(mainBinds).toEqual(mainBindsAgain);
    expect(mainBinds[0]).toMatch(/^odinrun-cache-[0-9a-f]{20}:\/workspace\/node_modules$/);
    expect(mainBinds[1]).toMatch(/^odinrun-cache-[0-9a-f]{20}:\/workspace\/\.npm$/);
    expect(featBinds[0]).not.toBe(mainBinds[0]);
  });

  it("supports explicit named volume + mountPath and respects PERSISTENT_CACHE_VOLUMES=false", () => {
    const explicit = buildCacheVolumeBinds("owner/repo", "main", {
      key: "custom",
      volume: "shared-npm-cache",
      mountPath: "/root/.npm",
      paths: ["/root/.npm"],
    });
    expect(explicit).toEqual(["shared-npm-cache:/root/.npm"]);

    process.env.PERSISTENT_CACHE_VOLUMES = "false";
    expect(
      buildCacheVolumeBinds("owner/repo", "main", { key: "npm", paths: ["node_modules"] }),
    ).toEqual([]);
  });
});
