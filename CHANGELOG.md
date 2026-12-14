# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.0.0] - 2026-12-14

### Changed
- **Headless CLI-First Architecture (UI to CLI)**:
  - Transitioned OdinRun to a headless control-plane + runner architecture (`./odinrun start` with SQLite + In-Memory queue) operated via the `pos` / `odinrun` CLI (`@odinrun/cli` v2.0.0).
  - Removed the web frontend container from default Compose orchestration in favor of terminal-first workflows (`pos setup`, `pos pipelines`, `pos runs watch`, `pos logs -f`, `pos diagnose`, `pos rules`, `pos analytics`).

### Added
- **Event Bus Enrichment & Sinks**:
  - Upgraded [`ObservabilityService`](api/src/services/observabilityService.ts) and runner [`InProcessEventBus`](runner/src/InProcessEventBus.ts) with canonical envelope normalization, bounded run-context caching (`pipelineId`, `runnerId`), `AsyncLocalStorage` request/trace correlation (`x-request-id`, W3C `traceparent`), explicit-ID deduplication, pluggable enrichers, and error-isolated `IObservabilitySink` fanout.
  - Emitted enriched lifecycle events across `runnerService`, `webhookService`, `runService`, `remediationService`, `staleRunRecovery`, `runnerFleetMonitor`, and `stage-runner`.
- **Prometheus Observability (`PrometheusSink` & `/metrics`)**:
  - Added zero-dependency [`PrometheusSink`](api/src/services/prometheusSink.ts) tracking run, stage, resource/cost, log, artifact, remediation, retry, runner fleet, event bus, HTTP request, and Node.js runtime metrics.
  - Exposed `GET /metrics` (`text/plain; version=0.0.4; charset=utf-8`, with optional `METRICS_AUTH_TOKEN` bearer auth) and HTTP request metrics middleware.
  - Added `pos metrics [--raw] [--filter <pattern>] [--json]` command to `@odinrun/cli` to inspect Prometheus metrics directly from the terminal.

## [1.0.0] - 2026-09-20

### Added
- **Rebranded to OdinRun**:
  - Rebranded platform to **OdinRun** with `./odinrun` CLI script (`start`, `stop`, `advanced`, `status`, `logs`, `doctor`).
  - Supported `.odinrun.yml` pipeline schema definition with backward-compatible `.pipelineos.yml` fallback.
- **Real-Time Docker Telemetry**:
  - Live CPU and Memory utilization streaming from Docker Engine API per pipeline stage with visual telemetry charts.
- **AI Failure Diagnosis (Ollama & OpenAI)**:
  - Added support for local **Ollama** LLM models (`llama3`) for 100% on-premise AI root-cause analysis alongside OpenAI.
- **Interactive Web Setup Wizard**:
  - Guided onboarding wizard at `/setup` for automatic project detection and pipeline initialization.
- **Multi-Repository Workspaces**:
  - Tabbed repository dashboard allowing users to group, inspect, and isolate runs across multiple repositories.
- **Resilient Fleet Scheduling & Claim Leases**:
  - 60-second claim lease expirations (`claimExpiresAt`) and workspace fallback checks (`existsSync`) preventing queued run hangs.
  - Case-insensitive GitHub PAT secret resolution (`github_pat` / `GITHUB_PAT`).
- **Help & Documentation Center**:
  - Interactive `/help` documentation page with setup guides for GitHub Integration, Ollama LLM, and pipeline configuration.

## [0.2.1] - 2026-07-13

### Fixed
- Fixed missing runner internal remediation rules route (`GET /internal/remediation/rules` and `POST /internal/remediation/rules/:id/outcomes`).
- Fixed global JWT authentication middleware (`requireAuth`) intercepting unit test routes and improved cookie token parsing.
- Resolved all strict TypeScript compilation issues (`npm run build`) across `@pipeline-os/api`, `@pipeline-os/runner`, and `@pipeline-os/frontend`.
- Resolved all ESLint warnings and errors (`npx eslint .`) across all packages (`api`, `runner`, `frontend`), achieving zero lint errors.

### Added

- Redis service wiring (`REDIS_URL`) to support durable job queues.
- BullMQ worker scaffolding for Redis-backed webhook processing.
- Webhook ingress now enqueues jobs via BullMQ (durable Redis-backed queue).
- Run claiming now uses a renewable lease (`claimedBy`, `claimExpiresAt`) for multi-runner safety.
- Runner identity (`RUNNER_ID` / `x-runner-id`) is now used to renew claim leases.

### Documentation

- Update architecture docs for Redis/BullMQ queueing and lease-based claiming.

## [0.1.0] - 2026-04-07

### Added

- GitHub webhook intake (HMAC validation) and queued runs persisted in MongoDB.
- Runner that fetches `.pipelineos.yml`, executes Docker stages, and streams logs back to the API.
- React dashboard for run history, run detail, and live logs.
- Intelligence layer:
  - Flakiness scoring and heatmap analytics.
  - Stage failure diagnosis (heuristics + optional OpenAI summary).
  - Remediation rules engine with rule-driven retries and effectiveness tracking.
  - Stage cost metrics (CPU/memory sampling) with cost aggregation analytics.

