# Getting Started with OdinRun

OdinRun is a headless, CLI-first CI/CD platform. You can launch the full control plane and runner stack in under 60 seconds using Docker Compose and control everything via `./odinrun` or `pos`.

---

## 📋 Prerequisites

* **Docker Engine** (or Docker Desktop with Compose v2)
* **Node.js 22+** (for running the CLI or services locally; Docker containers use `node:24-alpine`)
* **Git**

---

## ⚡ Option 1: Simple Mode (SQLite + Socket Proxy)

Simple Mode launches OdinRun with SQLite persistence, a SQLite-backed durable webhook job queue (`webhook_jobs`), and `tecnativa/docker-socket-proxy` isolating the Docker socket.

```bash
# 1. Clone the OdinRun repository
git clone https://github.com/FoldedOdin/OdinRun.git
cd OdinRun

# 2. Copy the default environment template
cp deploy/.env.example deploy/.env

# 3. Start OdinRun (docker-proxy + api + runner)
./odinrun start

# 4. (Optional) Install the CLI globally as `pos` / `odinrun`
cd cli && npm install && npm run build && npm install -g .
```

Verify connectivity and onboard your first repository from the terminal:

```bash
pos doctor
pos init --url http://localhost:3001
pos setup init https://github.com/owner/repo --write --commit
pos runs ls
pos metrics --filter odinrun_
```

---

## 🏭 Option 2: Advanced Mode (Production)

Advanced Mode deploys a production-scale architecture powered by **MongoDB**, **Redis (BullMQ)**, **Jaeger Distributed Tracing**, and **`docker-proxy`**.

```bash
./odinrun advanced
```

### Deployed Services & Ports in Advanced Mode

| Service | Port | Description |
|---|---|---|
| **API Service** | `3001` | Headless REST API, SSE/WS log streams, `/metrics`, & Webhook Ingress |
| **Runner Service** | — | Polls API, clones via ephemeral credentials, executes hardened stage containers |
| **Docker Proxy** | `2375` (internal) | Socket proxy restricting runner Docker API access |
| **MongoDB** | `27017` (`27019` host) | Persistent Document Database |
| **Redis** | `6379` | Distributed BullMQ Job Queue |
| **Jaeger UI** | `16686` | Distributed Tracing Dashboard |
| **Jaeger OTLP** | `4318` | OpenTelemetry Collector Port |
