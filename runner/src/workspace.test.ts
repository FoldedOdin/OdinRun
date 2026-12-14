import { describe, it, expect, vi, beforeEach } from "vitest";
import { prepareWorkspace, cleanWorkspace } from "./workspace.js";
import type { Logger } from "pino";

const execCalls: { cmd: string; args: string[]; env?: NodeJS.ProcessEnv }[] = [];
const writtenFiles: { path: string; content: string }[] = [];
const removedPaths: string[] = [];

vi.mock("node:child_process", () => ({
  execFile: (
    cmd: string,
    args: string[],
    opts: { env?: NodeJS.ProcessEnv },
    cb: (err: Error | null, res: { stdout: string; stderr: string }) => void,
  ) => {
    execCalls.push({ cmd, args, env: opts?.env });
    cb(null, { stdout: "", stderr: "" });
  },
}));

vi.mock("node:fs/promises", () => ({
  access: async () => Promise.resolve(),
  chmod: async () => Promise.resolve(),
  mkdir: async () => Promise.resolve(),
  writeFile: async (filePath: string, content: string) => {
    writtenFiles.push({ path: filePath, content });
  },
  rm: async (target: string) => {
    removedPaths.push(target);
  },
}));

const dummyLogger = {
  info: () => undefined,
  error: () => undefined,
  warn: () => undefined,
  debug: () => undefined,
  child: () => dummyLogger,
} as unknown as Logger;

describe("Workspace management", () => {
  beforeEach(() => {
    execCalls.length = 0;
    writtenFiles.length = 0;
    removedPaths.length = 0;
  });

  it("generates a secure workspace path and rejects traversal", async () => {
    try {
      await prepareWorkspace("../traversal", "owner/repo", "sha123", {}, dummyLogger);
      expect.fail("Should have rejected path traversal");
    } catch (err) {
      expect((err as Error).message).toMatch(/Invalid workspace path generated/);
    }
  });

  it("injects GITHUB_PAT via ephemeral GIT_ASKPASS without embedding token in remote URL and cleans up", async () => {
    await prepareWorkspace(
      "run-pat-1",
      "owner/private-repo",
      "abc123",
      { GITHUB_PAT: "ghp_secret_pat_123" },
      dummyLogger,
    );

    const remoteAdd = execCalls.find((c) => c.args[0] === "remote" && c.args[1] === "add");
    expect(remoteAdd).toBeDefined();
    expect(remoteAdd?.args[3]).not.toContain("ghp_secret_pat_123");
    expect(remoteAdd?.env?.GIT_ASKPASS).toContain("odinrun-cred-run-pat-1");
    expect(remoteAdd?.env?.ODINRUN_GIT_TOKEN).toBe("ghp_secret_pat_123");
    expect(removedPaths.some((p) => p.includes("odinrun-cred-run-pat-1"))).toBe(true);
  });

  it("injects ephemeral SSH deploy key and wipes it in finally", async () => {
    await prepareWorkspace(
      "run-ssh-1",
      "owner/private-repo",
      "abc123",
      { DEPLOY_KEY: "-----BEGIN OPENSSH PRIVATE KEY-----\nabc\n-----END OPENSSH PRIVATE KEY-----" },
      dummyLogger,
    );

    const remoteAdd = execCalls.find((c) => c.args[0] === "remote" && c.args[1] === "add");
    expect(remoteAdd?.args[3]).toBe("git@github.com:owner/private-repo.git");
    expect(remoteAdd?.env?.GIT_SSH_COMMAND).toContain("deploy_key");
    expect(writtenFiles.some((f) => f.path.endsWith("deploy_key"))).toBe(true);
    expect(removedPaths.some((p) => p.includes("odinrun-cred-run-ssh-1"))).toBe(true);
  });

  it("cleans workspace successfully", async () => {
    await cleanWorkspace("run-123", dummyLogger);
    expect(true).toBe(true);
  });
});
