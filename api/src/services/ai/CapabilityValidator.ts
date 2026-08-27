import type { RecoveryActionDecision } from "../remediation/RecoveryActions.js";

export class CapabilityValidator {
  /**
   * Validates if a proposed RecoveryActionDecision can be executed given a runner's labels/capabilities.
   * For example, if the action is 'docker pull', the runner must have the 'docker' capability.
   * If it fails validation, returns false.
   */
  static isValid(decision: RecoveryActionDecision, runnerCapabilities: string[]): boolean {
    if (decision.action !== "command" || !decision.command) {
      return true; // Retries, etc., are inherently capable everywhere for now
    }

    const capabilities = runnerCapabilities.map(c => c.toLowerCase());
    const command = decision.command.trim().toLowerCase();
    const binary = command.split(" ")[0];

    // Map common binaries to required capabilities
    const binaryToCapability: Record<string, string[]> = {
      "docker": ["docker"],
      "kubectl": ["kubectl", "kubernetes"],
      "npm": ["npm", "node"],
      "pip": ["pip", "python"],
      "apt": ["apt", "linux", "debian", "ubuntu"],
    };

    const requiredCaps = binaryToCapability[binary];
    if (requiredCaps) {
      // Runner must have AT LEAST ONE of the required capabilities
      const hasCapability = requiredCaps.some(rc => capabilities.includes(rc));
      if (!hasCapability) {
        return false;
      }
    }

    return true;
  }
}
