# CLI Reference (`./odinrun`)

The `./odinrun` CLI script provides simple administration tools to launch, inspect, stop, and diagnose your OdinRun deployment.

---

## 💻 Commands

### `./odinrun start`
Starts OdinRun in **Simple Mode** (SQLite database + In-Memory event queue). Ideal for local development or single-server deployment.

### `./odinrun advanced`
Starts OdinRun in **Advanced Mode** (MongoDB + Redis + Jaeger distributed tracing). Ideal for production multi-node environments.

### `./odinrun stop`
Stops all running OdinRun containers gracefully.

### `./odinrun logs`
Tails real-time container log output across all active services (`api`, `runner`, `frontend`, etc.).

### `./odinrun doctor`
Runs diagnostic health checks on your host system:
* Verifies Docker daemon status and API responsiveness.
* Checks node runtime versions.
* Validates `.env` file configurations.
* Confirms port accessibility (`3000`, `3001`).
