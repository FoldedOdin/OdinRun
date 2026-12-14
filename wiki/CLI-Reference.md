# CLI Reference (`./odinrun` and `pos`)

OdinRun operates as a headless backend (`api` + `runner`) controlled entirely from the command line via `./odinrun` or the global `pos` CLI (`@odinrun/cli`).

---

## Stack Lifecycle (`./odinrun`)

- `./odinrun start` — Starts the headless stack (`api` + `runner` with SQLite + In-Memory queue).
- `./odinrun advanced` — Starts the Advanced stack (`mongo`, `redis`, `jaeger`, `api`, `runner`).
- `./odinrun stop` — Stops all running OdinRun containers gracefully.
- `./odinrun restart` — Rebuilds and restarts the containers.
- `./odinrun status` — Shows running container status.
- `./odinrun logs` — Tails Docker Compose container logs across active services.
- `./odinrun update` — Pulls latest changes, rebuilds containers, and rebuilds the CLI.
- `./odinrun doctor` — Runs health diagnostics against the API (`pos doctor`).
- `./odinrun cli <args...>` — Forwards any command directly to the CLI.

---

## Global CLI Options (`pos` / `./odinrun <subcommand>`)

All operation commands accept:
- `-u, --url <url>` — Override API base URL (`ODINRUN_URL` / `PIPELINEOS_URL`, default `http://localhost:3001`)
- `-k, --api-key <key>` — Override API key (`ODINRUN_API_KEY` / `PIPELINEOS_API_KEY` / `INTERNAL_API_KEY`)
- `--json` — Emit machine-readable JSON output

---

## Operations

### Setup & Health
- `pos init [--url <url>] [--api-key <key>]` — Save API URL and key for the CLI.
- `pos doctor` — Check API, database, queue, runner fleet, and GitHub App status.
- `pos metrics [--raw] [--filter <pattern>]` — Fetch and display Prometheus observability metrics from `/metrics` (supports `--json`).
- `pos setup status` — Check whether pipelines and GitHub credentials are configured.
- `pos setup init <repoUrl> [--branch main] [--write] [--commit]` — Detect project context, generate `.odinrun.yml`, optionally write it locally or register & trigger an initial run.

### Pipelines & Repositories
- `pos pipelines list` (alias `ls`) — List connected repositories.
- `pos pipelines add <owner/repo> [--webhook-url <url>] [--auto-webhook]` — Connect a repository.
- `pos pipelines rm <owner/repo>` — Remove a repository.
- `pos pipelines trigger <owner/repo> [--branch <name>] [--commit <sha>] [--file .odinrun.yml] [--follow]` — Queue a manual run and optionally stream live logs.
- `pos pipelines secrets list|set|rm` — Manage pipeline-scoped secrets.

### Runs, Logs & Artifacts
- `pos runs ls [--pipeline <id>] [--page 1] [--limit 20]` — List recent runs.
- `pos runs inspect <runId>` — Show run metadata, stage metrics, and remediation attempts.
- `pos runs replay <runId> [--triggered-by <name>] [--follow]` — Replay an existing run.
- `pos runs watch <runId>` — Stream live logs and stage/run status events over SSE.
- `pos runs logs <runId> [stageName] [--follow]` (or `pos logs <runId>`) — Print stored stage logs or follow live output.
- `pos runs artifacts <runId>` / `pos artifacts list <runId>` — List artifacts for a run.
- `pos artifacts download <runId> <name> [--out <path>]` (or `--by-id <artifactId>`) — Download an artifact archive.

### Secrets & Settings
- `pos secrets ls|set|rm` — Manage global runtime secrets (supports `--stdin` on `set`).
- `pos settings get [key]` / `pos settings set <key> <value> [--json-value]` — Read and update runtime settings (e.g., `github_pat`).

### Auto-Remediation, AI Diagnosis & Runners
- `pos rules list [--pipeline <id>]` — List remediation rules.
- `pos rules add --name <name> --stage <pattern> --action <retry|command|cleanup> ...` — Create a remediation rule.
- `pos rules rm <id>` — Delete a remediation rule.
- `pos diagnose <runId> <stageName> [--heuristic]` — Run AI (or fast local heuristic) failure diagnosis.
- `pos history [--pipeline <id>]` — View AI remediation history.
- `pos runners list` / `pos runners drain <runnerId>` — Inspect and drain execution runners.

### Analytics
- `pos analytics pipelines` — List pipelines with analytics data.
- `pos analytics flakiness <pipelineId>` — Show stage flakiness scores.
- `pos analytics heatmap <pipelineId> [--days 7]` — Render terminal flakiness heatmap.
- `pos analytics trends [--days 14]` — Render daily pass/fail trends.
- `pos analytics costs <pipelineId> [--days 14] [--limit 10]` — Show top stage compute costs.
