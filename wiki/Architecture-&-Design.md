# Architecture & System Design

OdinRun is built as a modular, headless control-plane and runner fleet with pluggable storage, queue, AI, and observability adapters.

---

## 🏛️ System Architecture

```mermaid
graph TD
    CLI[OdinRun CLI - pos / odinrun] <-->|REST / SSE / WS / metrics| API[OdinRun API Service]
    GitHub[GitHub Webhook / Polling] -->|Push / PR Events| API
    API <--> Store[(Persistence: SQLite / MongoDB)]
    API <--> Queue[(Job Queue: SQLite webhook_jobs / Redis BullMQ)]
    API <-->|Internal API| Runner[OdinRun Runner Service]
    Runner <-->|DOCKER_HOST tcp://docker-proxy:2375| Proxy[Docker Socket Proxy]
    Proxy <-->|Read-only sock| Docker[Host Docker Daemon]
    API -->|Enriched Events| Bus[ObservabilityService + PrometheusSink]
```

---

## 📦 Core Packages

### 1. API Control Plane (`api/`)
* **Role**: Handles webhook ingestion, durable job queueing, atomic run scheduling, offset-indexed SSE/WebSocket log streaming (`RunLogRingBuffer`), Prometheus metrics (`GET /metrics`), AI failure diagnosis, and auto-remediation rules.
* **Technology**: Node.js, Express 5, `ws`, `better-sqlite3` / `mongoose`, `bullmq`, Vitest.

### 2. Runner Fleet (`runner/`)
* **Role**: Claims queued runs, clones repositories using ephemeral `tmpfs` `GIT_ASKPASS` or `0600` SSH deploy keys (wiped in `finally`), executes hardened Docker containers (`CapDrop: ALL`, `no-new-privileges`, validated bind mounts), mounts persistent cache volumes, resolves artifact globs, and reconciles orphaned `odinrun.managed=true` containers on startup.
* **Technology**: Node.js, `dockerode`, `yaml`, Vitest.

### 3. Headless CLI (`cli/`)
* **Role**: Zero-dependency terminal control plane (`pos` / `odinrun`) built on Commander, native global `fetch`, and `node:util` `styleText`.

### 4. Shared Schema Package (`shared/`)
* **Role**: Provides `@odinrun/shared` runtime schema validation for `.odinrun.yml` (with line-accurate YAML AST locations) and API request payloads.

---

## 🔄 Pluggable Adapters & Observability

* **Persistence Adapters**: `SqlitePersistenceAdapter` (Simple Mode) and `MongoPersistenceAdapter` (Advanced Mode).
* **Job Queue Adapters**: `SqliteJobQueue` (`webhook_jobs` table with crash/orphan recovery in Simple Mode) and `RedisJobQueue` (BullMQ in Advanced Mode).
* **Log & Artifact Storage**: `LocalLogStorageAdapter` / `LocalArtifactStorageAdapter` or `S3LogStorageAdapter` / `S3ArtifactStorageAdapter` (S3 / MinIO).
* **Observability Bus & Sinks**: `ObservabilityService` enriches events with correlation/trace context (`AsyncLocalStorage`), run-context caching, and explicit-ID deduplication, fanning out to `PrometheusSink` (`/metrics`) and SSE/WebSocket streams (`?fromOffset=`).
