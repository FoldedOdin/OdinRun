import { describe, it, expect } from "vitest";
import { SecretRedactor } from "./SecretRedactor.js";

describe("SecretRedactor", () => {
  it("should redact GitHub Personal Access Tokens", () => {
    const input = "Using token ghp_1234567890abcdef1234567890abcdef1234 for auth";
    const result = SecretRedactor.redact(input);
    expect(result).toBe("Using token [REDACTED] for auth");
  });

  it("should redact generic Bearer tokens", () => {
    const input = "Authorization: Bearer super-secret-token-123";
    const result = SecretRedactor.redact(input);
    expect(result).toBe("Authorization: Bearer [REDACTED]");
  });

  it("should redact passwords and generic api keys", () => {
    const dummyKey = "sk_live_" + "1234567890abcdef12345678";
    const input = `const password = "my_super_secret_pwd"; const api_key="${dummyKey}"`;
    const result = SecretRedactor.redact(input);
    expect(result).toContain('const password = "[REDACTED]"');
    expect(result).toContain('const api_key="[REDACTED]"');
  });

  it("should redact JWT tokens", () => {
    const input = "Token is eyJhbGciOiJIUzI1NiIsInR5cCI.eyJzdWIiOiIxMjM0NTY3ODkw.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";
    const result = SecretRedactor.redact(input);
    expect(result).toBe("Token is [REDACTED]");
  });

  it("should redact explicit extra secrets passed as arguments", () => {
    const input = "My db url is mongodb://user:pass@localhost:27017/db";
    const result = SecretRedactor.redact(input, ["mongodb://user:pass@localhost:27017/db"]);
    expect(result).toBe("My db url is [REDACTED]");
  });
  
  it("should handle empty inputs gracefully", () => {
    expect(SecretRedactor.redact("")).toBe("");
    expect(SecretRedactor.redact("safe string without secrets")).toBe("safe string without secrets");
  });
});
