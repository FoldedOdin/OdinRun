export class SafetyPolicy {
  // Commands that are explicitly forbidden (even if they start with a safe command)
  private static deniedPatterns = [
    /rm\s+-rf/i,
    /curl.*\|.*bash/i,
    /wget.*\|.*bash/i,
    /sudo/i,
    />\s*\/dev\/sd/i,     // Overwriting disks
    /mkfs/i,              // Formatting
    /reboot/i,
    /shutdown/i,
    /killall/i,
    /docker\s+system\s+prune\s+-a/i,
    /kubectl\s+delete\s+(all|namespace)/i
  ];

  // Commands that are permitted to be run autonomously.
  // Note: the command itself might have arguments, so we check if the base command is in this list.
  private static allowedPrefixes = [
    "npm cache clean",
    "npm install",
    "npm ci",
    "npm rebuild",
    "npm prune",
    "yarn cache clean",
    "yarn install",
    "pnpm install",
    "pnpm store prune",
    "go mod tidy",
    "go mod download",
    "go clean",
    "pip install",
    "poetry install",
    "cargo clean",
    "cargo fetch",
    "docker image rm",
    "docker rmi",
    "docker pull",
    "apt update",
    "retry" // Pseudo-command for just retrying
  ];

  static isCommandAllowed(command: string): boolean {
    if (!command) return false;
    const trimmed = command.trim();
    if (trimmed.length === 0) return false;

    // Check denied list first
    for (const pattern of this.deniedPatterns) {
      if (pattern.test(trimmed)) {
        return false;
      }
    }

    // Check if the command starts with an allowed prefix
    for (const prefix of this.allowedPrefixes) {
      if (trimmed.startsWith(prefix)) {
        return true;
      }
    }

    return false;
  }
}
