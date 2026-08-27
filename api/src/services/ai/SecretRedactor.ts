export class SecretRedactor {
  // Regexes for common secret patterns
  private static exactReplacementPatterns = [
    // AWS Access Key ID
    /(?<![A-Z0-9])[A-Z0-9]{20}(?![A-Z0-9])/g,
    // AWS Secret Access Key (approximated as 40 base64 chars)
    /(?<![A-Za-z0-9/+=])[A-Za-z0-9/+=]{40}(?![A-Za-z0-9/+=])/g,
    // GitHub Personal Access Token
    /ghp_[a-zA-Z0-9]{36}/g,
    // GitHub OAuth Access Token
    /gho_[a-zA-Z0-9]{36}/g,
    // Stripe Standard API Key
    /sk_live_[0-9a-zA-Z]{24}/g,
    // JWT Tokens (approximate)
    /ey[A-Za-z0-9-_=]+\.ey[A-Za-z0-9-_=]+\.?[A-Za-z0-9-_.+/=]*/g,
    // SSH Private Keys
    /-----BEGIN (?:RSA|OPENSSH|DSA|EC|PGP) PRIVATE KEY-----[a-zA-Z0-9\s/+=]+-----END (?:RSA|OPENSSH|DSA|EC|PGP) PRIVATE KEY-----/g,
  ];

  // Group 1 will be kept, Group 2 will be replaced
  private static groupReplacementPatterns = [
    // Generic API Keys or Bearer tokens
    /(Bearer\s+)([a-zA-Z0-9._-]+)/gi,
    // Assignments for token, api_key, password
    /(api_key\s*[:=]\s*["']?)([a-zA-Z0-9_-]+)(["']?)/gi,
    /(token\s*[:=]\s*["']?)([a-zA-Z0-9_-]+)(["']?)/gi,
    /(password\s*[:=]\s*["']?)([^"'\s]+)(["']?)/gi,
  ];

  static redact(input: string, extraSecrets: string[] = []): string {
    if (!input) return input;
    
    let redacted = input;
    
    // First, redact explicit known secrets (from env vars for example)
    for (const secret of extraSecrets) {
      if (secret && secret.length > 4) {
        // Simple string replacement across the text
        const escapeRegExp = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        redacted = redacted.replace(new RegExp(escapeRegExp(secret), "g"), "[REDACTED]");
      }
    }

    for (const pattern of this.exactReplacementPatterns) {
      redacted = redacted.replace(pattern, "[REDACTED]");
    }

    for (const pattern of this.groupReplacementPatterns) {
      redacted = redacted.replace(pattern, (_match, prefix, _secret, suffix) => {
        const s = typeof suffix === "string" ? suffix : "";
        return `${prefix}[REDACTED]${s}`;
      });
    }

    return redacted;
  }
}
