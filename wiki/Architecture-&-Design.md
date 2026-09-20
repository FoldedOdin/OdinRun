# Architecture & System Design

OdinRun is built with a modular, pluggable architecture designed to run on a single machine or scale across a multi-node cluster.

---

## 🏛️ System Architecture

```mermaid
graph TD
    Client[Browser / React Dashboard] <-->|HTTP / WebSockets| API[OdinRun API Service]
    GitHub[GitHub Webhook / Polling] -->|Push Events| API
    API <--> Store[(Persistence Layer: SQLite / MongoDB)]
    API <--> Queue[(Event Queue: InMemory / Redis)]
    API <--> Runner[OdinRun Runner Service]
    Runner <--> Docker[Docker Engine API]
```

---

## 📦 Core Services

### 1. API Service (`api/`)
* **Role**: Controls job scheduling, webhook ingestion, REST API endpoints, real-time WebSocket log streaming, and AI failure analysis.
* **Technology**: Node.js, Express, WebSockets, Vitest.

### 2. Runner Service (`runner/`)
* **Role**: Polling worker fleet process that claims queued pipeline runs, fetches workspace code, spawns Docker containers, streams live stdout/stderr, and calculates resource telemetry.
* **Technology**: Node.js, `dockerode`, systemic process management.

### 3. Frontend Dashboard (`frontend/`)
* **Role**: Modern React interface providing real-time telemetry graphs, live log output streaming, remediation rule configuration, and repository metrics.
* **Technology**: React 18, Vite, Tailwind CSS, Lucide icons.

---

## 🔄 Pluggable Adapters

OdinRun abstracts data storage and event queueing through unified interface contracts:

* **Persistence Adapters**: Switch between `SqlitePersistenceAdapter` (Simple Mode) and `MongoPersistenceAdapter` (Advanced Mode).
* **Queue Adapters**: Switch between `InMemoryQueueAdapter` and `RedisQueueAdapter`.
* **Telemetry & Logging**: Live resource stats (CPU/RAM) streaming directly from the Docker socket per active container.
