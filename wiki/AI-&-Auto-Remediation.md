# AI Diagnosis & Auto-Remediation

OdinRun goes beyond standard CI/CD runtimes by embedding intelligent failure analysis and automatic remediation capabilities.

---

## 🤖 AI Root Cause Analysis

When a pipeline stage fails, OdinRun extracts failure logs and sends them to your configured AI provider to generate actionable diagnosis reports.

### Supported AI Providers

1. **Ollama (Local & Private - Recommended)**:
   - Uses locally hosted open LLMs (e.g. `llama3`, `codellama`, `mistral`).
   - Keeps 100% of pipeline logs inside your infrastructure.
   - Configure in `deploy/.env`:
     ```env
     LLM_PROVIDER=ollama
     OLLAMA_BASE_URL=http://localhost:11434
     OLLAMA_MODEL=llama3
     ```

2. **OpenAI**:
   - Uses OpenAI models (`gpt-4o`, `gpt-4-turbo`).
   - Configure in `deploy/.env`:
     ```env
     LLM_PROVIDER=openai
     OPENAI_API_KEY=sk-...
     ```

---

## 🛠️ Auto-Remediation Engine

OdinRun allows you to configure automated recovery rules. When a pipeline stage fails with a matching log pattern or exit code, OdinRun can automatically apply recovery actions (e.g., auto-retrying, dynamic variable injection, or clearing caches).

### Configuring Rules

In the OdinRun React Dashboard $\rightarrow$ **Rules**:

1. **Rule Name**: e.g., `Retry Flaky Integration Tests`
2. **Match Pattern**: e.g., `ETIMEDOUT` or exit code `137` (OOM)
3. **Action**: `Retry Stage` (with configurable max attempts & backoff delay)
