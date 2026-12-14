# AI Diagnosis & Auto-Remediation

OdinRun embeds automated log preprocessing, AI root-cause analysis, and rule-based recovery actions driven directly from the CLI.

---

## 🤖 AI Root Cause Analysis

When a pipeline stage fails, OdinRun preprocesses the failure logs via `LogPreprocessor` before invoking your AI provider:
* **ANSI Stripping**: Removes terminal color/control escape sequences.
* **High-Signal Extraction**: Captures `Error:`, `FATAL`, `panic:`, `AssertionError`, `npm ERR!`, `TS\d{4}:`, and non-zero exit code blocks with surrounding context.
* **Context Window Budgeting**: Slices the final ~150 lines within a 10,000-character budget so local LLMs do not overflow their context window.
* **Secret Redaction**: Scrubs tokens, PATs, Bearer headers, and private keys via `SecretRedactor` before sending logs externally.

Run diagnosis manually at any time from the CLI:

```bash
pos diagnose <runId> <stageName>               # AI-powered diagnosis
pos diagnose <runId> <stageName> --heuristic   # Fast local regex scan
pos history --pipeline owner/repo              # View AI remediation history
```

### Supported AI Providers

1. **Ollama (Local & Private — Recommended)**:
   ```env
   PIPELINEOS_AI_PROVIDER=ollama
   OLLAMA_API_URL=http://localhost:11434/api/chat
   OLLAMA_API_MODEL=llama3.1
   ```

2. **OpenAI**:
   ```env
   PIPELINEOS_AI_PROVIDER=openai
   OPENAI_API_KEY=sk-...
   OPENAI_API_MODEL=gpt-4o-mini
   ```

---

## 🛠️ Auto-Remediation Engine

Configure automated recovery rules from the CLI so matching failures trigger retries, cleanup commands, or remediation commands automatically:

```bash
# Retry up to 3 times on ETIMEDOUT with a 10s backoff
pos rules add \
  --name "Retry transient network timeouts" \
  --stage test \
  --action retry \
  --stderr ETIMEDOUT \
  --max-attempts 3 \
  --backoff 10

# List or remove rules
pos rules list --pipeline owner/repo
pos rules rm <ruleId>
```
