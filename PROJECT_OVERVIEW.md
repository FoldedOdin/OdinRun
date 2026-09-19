# OdinRun — Project Overview & Architecture Roadmap

**OdinRun** is a self-hosted, container-native CI/CD runtime designed for developers and teams who value simplicity, visibility, and control. It provides an understandable, Docker-backed execution engine with live container telemetry and an AI-driven failure diagnosis dashboard.

---

## 🚀 Completed Capabilities (v1.0 Ready)

OdinRun has matured beyond basic MVP milestones into a full-featured, resilient self-hosted CI/CD ecosystem:

### 🔌 Core Execution & Multi-Repo Engine

- **GitHub Integration**: Secure HMAC-validated intake for `push` and `pull_request` events, combined with an automated background commit polling worker.
- **Docker Container Runner**: Executes isolated pipeline stages defined in `.odinrun.yml` (or `.pipelineos.yml`). Features topological dependency resolution (DAG).
- **Dual Database Persistence**: Operates in **Simple Mode** (SQLite) or **Advanced Mode** (MongoDB + Redis) for persistent run status tracking, stage timings, and telemetry logs.
- **Multi-Repository Workspaces**: Tabbed repository UI allowing users to group, inspect, and isolate pipeline runs across multiple repositories.
- **GitHub PAT & App Authentication**: Dynamically fetches pipeline definitions from target repositories at specific commit SHAs using configured PAT tokens or App credentials.

### 📊 Real-time Visibility & Telemetry

- **Live Container Telemetry**: Streams real-time CPU & Memory utilization metrics directly from the Docker Engine API per pipeline stage.
- **Live WebSocket Log Streaming**: Real-time log fan-out from the runner fleet to the React dashboard.
- **Waterfall & Flow Timelines**: Interactive visual timelines for inspecting stage durations, retries, and execution paths.

### 🧠 Intelligence & Self-Healing Reliability

- **Local & Cloud AI Failure Diagnosis**: Supports both local **Ollama** models (keeping data 100% on-premise) and **OpenAI** to generate automatic root-cause analysis cards on stage failures.
- **Auto-Remediation Engine**: Configurable rule engine matching log failure patterns (e.g. network timeouts) and triggering automated stage retries.
- **Flakiness Scoring**: Rolling window algorithm calculating stage "flake scores" to flag unstable procedures.
- **Fleet Resiliency & Claim Leases**: 60-second automatic claim expiration (`claimExpiresAt`) and atomic run scheduling prevent orphaned or zombie runs if a runner process crashes.

---

## 🛠️ Tech Stack

- **API**: Node.js 20+, Express, TypeScript, SQLite / MongoDB (Mongoose), Redis (Queue), WebSockets (`ws`), Pino Logger.
- **Runner**: Node.js, Dockerode (Docker Engine API), `simple-git`, YAML Parser.
- **Frontend**: React 18, Vite, Tailwind CSS, Lucide Icons, Recharts telemetry charts.
- **Deployment**: Single-command bring-up (`./odinrun start` or `./odinrun advanced`).

---

## 🗺️ Roadmap & Ecosystem Future

### 1️⃣ Advanced Intelligence & Analytics
- **Visual Remediation Rule Builder**: UI-driven creation of auto-remediation regex rules.
- **Stage Flakiness Heatmaps**: Multi-week visual tracking of test and stage stability.
- **Per-Stage Compute Cost Analytics**: Real-time visualization of compute resource costs.

### 2️⃣ Operational Scaling
- **Distributed Fleet Auto-Scaling**: Dynamic scaling of runner containers across multiple host nodes.
- **Stage Caching System**: Dedicated layer for caching build artifacts (`node_modules`, `vendor/`) between runs.
- **OpenTelemetry Tracing**: Deep distributed tracing via Jaeger for system-level performance debugging.

---

## 📝 Getting Started

```bash
# Start OdinRun (Simple Mode)
./odinrun start

# Start OdinRun (Advanced Mode: Mongo + Redis + Jaeger)
./odinrun advanced
```

Open **[http://localhost:3000](http://localhost:3000)** to launch the Setup Wizard.
