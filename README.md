# OdinRun

**Self-hosted, container-native, CLI-first CI/CD that understands your pipelines, not just runs them.**

OdinRun executes Docker-backed stages triggered by GitHub webhooks, commit polling, or the CLI, then goes further:
it streams real-time logs & telemetry to your terminal, diagnoses failures with AI (Ollama / OpenAI), tracks stage flakiness & compute costs, and runs configurable auto-remediation rules.
No cloud lock-in. No per-seat pricing. Runs entirely on your infrastructure.

---

## What makes OdinRun different?

| Capability | Feature & How It Works |
|---|---|
| **Headless CLI-First Stack** | Launches with SQLite and in-memory queues (`./odinrun start`) and operates completely from the terminal via `pos` or `./odinrun`. |
| **Live Terminal Streaming** | Real-time SSE log & status streaming directly to your terminal (`pos runs watch <runId>` / `pos logs -f <runId>`). |
| **AI Failure Diagnosis** | Instant AI-generated root cause analysis using local **Ollama** models or **OpenAI** (`pos diagnose <runId> <stage>`). |
| **Auto-Remediation** | Define intelligent rules from the CLI (`pos rules add ...`): *"If stage X fails with log pattern Y, execute remediation rule Z automatically."* |
| **GitHub Webhooks & Polling** | HMAC-verified webhook handler + background commit polling worker for push & PR triggers. |
| **Multi-Repo Management** | Connect, inspect, and trigger runs across multiple repositories with per-pipeline and global encrypted secrets. |
| **Resilient Runner Fleet** | Atomic run scheduling, automatic 60s claim lease expirations, and self-healing worker loops. |

---

## Quick start

**Prerequisites:** Docker Desktop (Compose v2), Node.js 20+

### Option 1: Simple Mode (SQLite + InMemory)

```bash
# 1. Clone the repository
git clone https://github.com/FoldedOdin/OdinRun.git
cd OdinRun

# 2. Copy default environment settings
cp deploy/.env.example deploy/.env

# 3. Start the headless OdinRun stack (API + Runner)
./odinrun start

# 4. (Optional) Install the CLI globally as `pos` / `odinrun`
cd cli && npm install && npm run build && npm install -g .
```

Verify health and start using the CLI:

```bash
./odinrun doctor
./odinrun setup init https://github.com/owner/repo --commit
./odinrun runs ls
```

### Option 2: Advanced Mode (Production with MongoDB & Redis)

For production scale and high availability:

```bash
./odinrun advanced
```

| Service | Port | Description |
|---|---|---|
| `api` | 3001 | Headless REST API, SSE/WebSocket streams, Webhook intake & Fleet Scheduler |
| `runner` | — | Polls API, prepares workspaces, executes Docker containers |
| `mongo` | 27017 | Primary document store (Advanced Mode) |
| `redis` | 6379 | Distributed event queue (Advanced Mode) |
| `jaeger` | 16686 / 4318 | Distributed tracing (Advanced Mode) |

---

## Connect your repository

### Step 1 — Add `.odinrun.yml` (or `.pipelineos.yml`) to your repo root

```yaml
name: "CI Build & Test"
on:
  - push
  - pull_request

stages:
  - name: install
    image: node:20-alpine
    run: npm ci

  - name: test
    image: node:20-alpine
    run: npm test
    depends_on:
      - install
```

Full schema reference → [`docs/pipeline-schema.md`](docs/pipeline-schema.md)

### Step 2 — Configure GitHub & Trigger from CLI

```bash
# Configure your GitHub PAT (stored encrypted in API settings)
pos settings set github_pat ghp_your_token_here

# Connect a repository
pos pipelines add owner/repo --auto-webhook

# Trigger a manual run and stream live logs
pos pipelines trigger owner/repo --follow
```

---

## Configuration

All configuration is managed via environment variables (see [`deploy/.env.example`](deploy/.env.example)) or `pos settings set <key> <value>`.

| Setting / Variable | Default | Description |
|---|---|---|
| `GITHUB_WEBHOOK_SECRET` | — | HMAC secret matching GitHub webhook configuration |
| `INTERNAL_API_KEY` | — | Shared auth key between API, Runner fleet, and CLI |
| `LLM_PROVIDER` | `ollama` | Choice of AI provider (`ollama` or `openai`) |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Endpoint for local Ollama AI model service |
| `OLLAMA_MODEL` | `llama3` | Ollama model name for AI failure diagnoses |
| `OPENAI_API_KEY` | — | API key for OpenAI diagnosis provider |

---

## CLI Reference

Every CLI command works either via `pos <command>` (global install) or `./odinrun <command>` (repo wrapper), and supports `--json` for scripting.

```bash
# Stack lifecycle
./odinrun start                                # Start headless stack (api + runner)
./odinrun advanced                             # Start Advanced Mode (Mongo + Redis + Jaeger)
./odinrun stop                                 # Stop all running containers
./odinrun logs                                 # Tail Docker Compose logs
./odinrun doctor                               # Run system health checks

# CLI operations (via `pos` or `./odinrun`)
pos init                                       # Configure API URL and API key
pos setup status                               # Check onboarding status
pos setup init <repoUrl> [--write] [--commit]  # Generate .odinrun.yml & optionally register
pos pipelines ls|add|rm|trigger                # Manage repositories and trigger runs
pos pipelines secrets ls|set|rm                # Manage per-pipeline secrets
pos runs ls|inspect|replay|logs|watch          # Inspect runs and stream live SSE logs
pos artifacts list|download                    # List and download build artifacts
pos secrets ls|set|rm                          # Manage global secrets
pos settings get|set                           # View and update runtime settings
pos rules list|add|rm                          # Manage auto-remediation rules
pos runners list|drain                         # Inspect and drain runners
pos diagnose <runId> <stageName> [--heuristic] # AI or heuristic failure diagnosis
pos history                                    # View AI remediation history
pos analytics flakiness|heatmap|trends|costs   # View stability & cost analytics
```

---

## Documentation & Help

- [CLI Reference](wiki/CLI-Reference.md)
- [Pipeline YAML Schema](docs/pipeline-schema.md)
- [Architecture Overview](docs/architecture.md)
- [GitHub Integration & Setup Guide](docs/github-app-setup.md)

---

## License

Apache-2.0 — see [LICENSE](LICENSE).
