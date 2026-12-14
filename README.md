# OdinRun

**Self-hosted, container-native, CLI-first CI/CD that understands your pipelines, not just runs them.**

OdinRun executes Docker-backed stages triggered by GitHub webhooks, commit polling, or the CLI, then goes further:
it streams offset-resumable logs & telemetry to your terminal, exposes Prometheus `/metrics` from an enriched event bus, diagnoses failures with preprocessed logs via AI (Ollama / OpenAI), tracks stage flakiness & compute costs, and runs configurable auto-remediation rules.
No cloud lock-in. No per-seat pricing. Runs entirely on your infrastructure.

---

## What makes OdinRun different?

| Capability | Feature & How It Works |
|---|---|
| **Headless CLI-First Stack** | Launches with SQLite persistence, a durable SQLite webhook queue, and a Docker socket proxy (`./odinrun start`), operated via `pos` or `./odinrun`. |
| **Isolated Container Execution** | Routes runner Docker calls through `tecnativa/docker-socket-proxy` (`DOCKER_HOST=tcp://docker-proxy:2375`), validates bind mounts, drops capabilities (`CapDrop: ALL`, `no-new-privileges`), and injects git credentials ephemerally via tmpfs. |
| **Enriched Event Bus & Prometheus** | Normalizes and correlates domain events across API & runner (`ObservabilityService` + `PrometheusSink`), exposing `GET /metrics` and `pos metrics`. |
| **Resumable Live Log Streaming** | Byte-offset-indexed ring buffer (`?fromOffset=` / `Last-Event-ID`) with automatic secret redaction over SSE (`pos runs watch` / `pos logs -f`) and WebSockets. |
| **Runtime Schema Validation** | Validates `.odinrun.yml` / `.pipelineos.yml` syntax, DAG cycles, `env` shapes, and API payloads via `@odinrun/shared` with line-accurate YAML errors before dispatching jobs. |
| **Persistent Cache Volumes & Globs** | Mounts deterministic per-repo/branch Docker cache volumes and resolves artifact globs (`dist/**/*.js`) safely to Local or S3/MinIO storage. |
| **AI Failure Diagnosis** | Strips ANSI codes, extracts `Error:`/`FATAL` blocks + ~150-line tail via `LogPreprocessor`, and queries local **Ollama** or **OpenAI** (`pos diagnose <runId> <stage>`). |
| **Auto-Remediation & Recovery** | Rule engine (`pos rules add ...`) plus startup reconciliation of orphaned SQLite jobs and `odinrun.managed=true` containers. |

---

## Quick start

**Prerequisites:** Docker Desktop (Compose v2), Node.js 22+ (Docker images use `node:24-alpine`)

### Option 1: Simple Mode (SQLite + Docker Socket Proxy)

```bash
# 1. Clone the repository
git clone https://github.com/FoldedOdin/OdinRun.git
cd OdinRun

# 2. Copy default environment settings
cp deploy/.env.example deploy/.env

# 3. Start the headless OdinRun stack (docker-proxy + api + runner)
./odinrun start

# 4. (Optional) Install the CLI globally as `pos` / `odinrun`
cd cli && npm install && npm run build && npm install -g .
```

Verify health, metrics, and start using the CLI:

```bash
./odinrun doctor
./odinrun setup init https://github.com/owner/repo --commit
./odinrun runs ls
pos metrics --filter odinrun_
```

### Option 2: Advanced Mode (Production with MongoDB, Redis & Jaeger)

For production scale and high availability:

```bash
./odinrun advanced
```

| Service | Port | Description |
|---|---|---|
| `api` | `3001` | Headless REST API, offset-resumable SSE/WS streams, `/metrics`, Webhook intake & Scheduler |
| `runner` | — | Polls API, clones via ephemeral credentials, executes hardened Docker containers |
| `docker-proxy` | `2375` (internal) | `tecnativa/docker-socket-proxy` isolating `/var/run/docker.sock` from `runner` |
| `mongo` | `27017` (`27019` host) | Primary document store (Advanced Mode) |
| `redis` | `6379` | Distributed BullMQ event queue (Advanced Mode) |
| `jaeger` | `16686` / `4318` | OpenTelemetry distributed tracing UI & OTLP collector (Advanced Mode) |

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
    cache:
      key: npm-deps
      paths:
        - node_modules

  - name: test
    image: node:20-alpine
    run: npm test
    depends_on:
      - install
    artifacts:
      - coverage/**/*.xml
```

Full schema reference → [`wiki/Pipeline-Schema.md`](wiki/Pipeline-Schema.md)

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
| `DOCKER_HOST` | `tcp://docker-proxy:2375` | Docker Engine endpoint used by the runner |
| `CONTAINER_HARDENING` | `true` | Applies `no-new-privileges` and `CapDrop: ALL` to stage containers |
| `PERSISTENT_CACHE_VOLUMES` | `true` | Mounts persistent Docker volumes per repo/branch/key for stage `cache` |
| `METRICS_AUTH_TOKEN` | — | Optional Bearer token protecting `GET /metrics` |
| `PIPELINEOS_AI_PROVIDER` | `mock` | Choice of AI provider (`ollama`, `openai`, or `mock`) |
| `OLLAMA_API_URL` | `http://localhost:11434/api/chat` | Endpoint for local Ollama AI service |
| `OLLAMA_API_MODEL` | `llama3.1` | Ollama model name for AI failure diagnoses |
| `OPENAI_API_KEY` | — | API key for OpenAI diagnosis provider |

---

## CLI Reference

Every CLI command works either via `pos <command>` (global install) or `./odinrun <command>` (repo wrapper), and supports `--json` for scripting.

```bash
# Stack lifecycle
./odinrun start                                # Start headless stack (docker-proxy + api + runner)
./odinrun advanced                             # Start Advanced Mode (Mongo + Redis + Jaeger)
./odinrun stop                                 # Stop all running containers
./odinrun logs                                 # Tail Docker Compose logs
./odinrun doctor                               # Run system health checks

# CLI operations (via `pos` or `./odinrun`)
pos init                                       # Configure API URL and API key
pos doctor                                     # Check API, DB, queue, runners, and GitHub App health
pos metrics [--raw] [--filter <pattern>]       # Inspect Prometheus metrics from GET /metrics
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

## Documentation & Wiki

- [Wiki Home](wiki/Home.md)
- [Getting Started](wiki/Getting-Started.md)
- [CLI Reference](wiki/CLI-Reference.md)
- [Pipeline YAML Schema](wiki/Pipeline-Schema.md)
- [Architecture & System Design](wiki/Architecture-&-Design.md)
- [AI & Auto-Remediation](wiki/AI-&-Auto-Remediation.md)
- [GitHub Integration](wiki/GitHub-Integration.md)
- [Troubleshooting & FAQs](wiki/Troubleshooting-&-FAQs.md)

---

## License

Apache-2.0 — see [LICENSE](LICENSE).
