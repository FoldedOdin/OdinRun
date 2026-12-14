import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { access, chmod, mkdir, rm, writeFile } from "node:fs/promises";
import { constants, existsSync } from "node:fs";
import os from "node:os";
import { join, resolve } from "node:path";
import type { Logger } from "pino";
import { getRunnerWorkspaceRoot } from "./config.js";

const execFileAsync = promisify(execFile);

async function pickEphemeralCredBaseDir(): Promise<string> {
  try {
    await access("/dev/shm", constants.W_OK | constants.X_OK);
    return "/dev/shm";
  } catch {
    return os.tmpdir();
  }
}

export async function prepareWorkspace(
  runId: string,
  repository: string,
  commitSha: string,
  secrets: Record<string, string>,
  logger: Logger,
): Promise<string> {
  const root = getRunnerWorkspaceRoot();
  const workspacePath = resolve(join(root, runId));

  // Security: path traversal check
  if (!workspacePath.startsWith(resolve(root))) {
    throw new Error("Invalid workspace path generated");
  }

  logger.debug({ runId, workspacePath }, "Creating workspace directory");
  await rm(workspacePath, { recursive: true, force: true });
  await mkdir(workspacePath, { recursive: true });

  const deployKey = (secrets.SSH_PRIVATE_KEY || secrets.DEPLOY_KEY || "").trim();
  const githubPat = (secrets.GITHUB_PAT || "").trim();

  let repoUrl = `https://github.com/${repository}.git`;
  let ephemeralDir: string | null = null;

  try {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      GIT_TERMINAL_PROMPT: "0",
    };

    if (deployKey !== "") {
      const base = await pickEphemeralCredBaseDir();
      ephemeralDir = join(base, `odinrun-cred-${runId}-${Date.now()}`);
      await mkdir(ephemeralDir, { recursive: true, mode: 0o700 });
      const keyPath = join(ephemeralDir, "deploy_key");
      await writeFile(keyPath, `${deployKey}\n`, { mode: 0o600 });
      await chmod(keyPath, 0o600);

      repoUrl = `git@github.com:${repository}.git`;
      env.GIT_SSH_COMMAND = `ssh -4 -i ${JSON.stringify(keyPath)} -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile=/dev/null`;
    } else if (githubPat !== "") {
      // Never embed PAT in .git/config remote URL; inject via ephemeral GIT_ASKPASS script
      const base = await pickEphemeralCredBaseDir();
      ephemeralDir = join(base, `odinrun-cred-${runId}-${Date.now()}`);
      await mkdir(ephemeralDir, { recursive: true, mode: 0o700 });
      const askpassPath = join(ephemeralDir, "askpass.sh");
      await writeFile(
        askpassPath,
        `#!/bin/sh\ncase "$1" in\n  *Username*) printf 'x-access-token\\n' ;;\n  *) printf '%s\\n' "$ODINRUN_GIT_TOKEN" ;;\nesac\n`,
        { mode: 0o700 },
      );
      await chmod(askpassPath, 0o700);
      env.GIT_ASKPASS = askpassPath;
      env.ODINRUN_GIT_TOKEN = githubPat;
      repoUrl = `https://x-access-token@github.com/${repository}.git`;
    } else if (
      repository.toLowerCase() === "foldedodin/kpm-clinic" &&
      existsSync("/freelance/kpm-clinic/.git")
    ) {
      repoUrl = "file:///freelance/kpm-clinic/.git";
    } else {
      env.GIT_SSH_COMMAND = "ssh -4 -o StrictHostKeyChecking=accept-new";
    }

    logger.info({ runId }, "Cloning repository");

    await execFileAsync("git", ["init"], { cwd: workspacePath, env });
    await execFileAsync("git", ["remote", "add", "origin", repoUrl], { cwd: workspacePath, env });
    try {
      await execFileAsync("git", ["fetch", "--depth", "1", "origin", commitSha], {
        cwd: workspacePath,
        env,
      });
    } catch {
      await execFileAsync("git", ["fetch", "origin", commitSha], {
        cwd: workspacePath,
        env,
      });
    }
    await execFileAsync("git", ["checkout", "FETCH_HEAD"], { cwd: workspacePath, env });

    logger.info({ runId, commitSha }, "Repository cloned successfully");
    return workspacePath;
  } catch (err) {
    logger.error({ err, runId, repository }, "Failed to clone repository");
    throw new Error("Repository clone failed");
  } finally {
    if (ephemeralDir) {
      await rm(ephemeralDir, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}

export async function cleanWorkspace(runId: string, logger: Logger): Promise<void> {
  const root = getRunnerWorkspaceRoot();
  const workspacePath = resolve(join(root, runId));

  if (!workspacePath.startsWith(resolve(root))) {
    throw new Error("Invalid workspace path generated");
  }

  try {
    logger.debug({ runId, workspacePath }, "Cleaning workspace directory");
    await rm(workspacePath, { recursive: true, force: true });
    logger.info({ runId }, "Workspace cleaned successfully");
  } catch (err) {
    logger.error({ err, runId, workspacePath }, "Failed to clean workspace");
  }
}
