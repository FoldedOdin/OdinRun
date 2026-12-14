# Contributing to OdinRun

Thanks for helping improve **OdinRun**!

## Development setup

### Prerequisites

- Docker Engine / Docker Desktop (Compose v2)
- Node.js 22+ (Docker images and CI use Node 24)

### Quick start from a fresh clone

```bash
cp deploy/.env.example deploy/.env
./odinrun start
```

Verify the stack and CLI:

- API health: `http://localhost:3001/health`
- Prometheus metrics: `http://localhost:3001/metrics`
- CLI diagnostics: `./odinrun doctor` (or `pos doctor` if installed globally from `cli/`)

For production-style local testing with MongoDB, Redis, and Jaeger:

```bash
./odinrun advanced
```

## Repository structure

- `api/`: Express 5 + TypeScript API (SQLite/MongoDB persistence, durable `SqliteJobQueue`/BullMQ, offset-resumable SSE/WS log streaming, `ObservabilityService` + `PrometheusSink` `/metrics`, AI diagnosis, and remediation engine)
- `runner/`: Docker stage executor (`dockerode` via `tecnativa/docker-socket-proxy`, ephemeral `tmpfs` git credentials, persistent cache volumes, artifact globbing, and `InProcessEventBus`)
- `cli/`: Zero-dependency CLI control plane (`pos` / `odinrun`, built on Commander, native `fetch`, and `node:util` `styleText`)
- `shared/`: `@odinrun/shared` runtime schema validators for `.odinrun.yml` and API payloads (`tsconfig.base.json`)
- `deploy/`: Docker Compose overrides and environment templates
- `wiki/` & `docs/`: documentation and architecture notes

## Quality gates

Run these checks before opening a PR:

```bash
cd shared && ../api/node_modules/.bin/tsc -p tsconfig.json
cd ../api && npm run lint && npm run format:check && npm run build && npm test
cd ../runner && npm run lint && npm run format:check && npm run build && npm test
cd ../cli && npm test && npm run build
```

## Pull request expectations

- Keep PRs focused; avoid unrelated refactors.
- Include a clear **Why this change** summary in the PR description.
- Add or update Vitest tests when changing core behavior or schemas.
- Never commit secrets (`.env`, `deploy/.env`, tokens, private keys). See [SECURITY.md](SECURITY.md).

## Reporting bugs & feature requests

Use GitHub Issues and include:

- What you expected vs. what happened
- Steps to reproduce (and `.odinrun.yml` snippet if relevant)
- Relevant logs or `pos doctor` output with all secrets redacted
