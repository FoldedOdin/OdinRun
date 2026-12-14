# Troubleshooting & FAQs

Find answers to common operational questions and troubleshooting steps for OdinRun.

---

## ❓ Frequently Asked Questions

### Q: Does OdinRun collect telemetry or send my code to third-party servers?
**No.** OdinRun is 100% self-hosted open-source software. All code, secrets, pipeline definitions, logs, and Prometheus metrics stay on your infrastructure. If you use local **Ollama** for AI diagnosis, AI processing also stays 100% local.

### Q: Which YAML filename should I use?
OdinRun checks for `.odinrun.yml`, `.odinrun.yaml`, `.pipelineos.yml`, and `.pipelineos.yaml` in that order. Use `.odinrun.yml` for new repositories.

### Q: How do I inspect Prometheus metrics?
Scrape `GET http://localhost:3001/metrics` directly, or run `pos metrics` (supports `--raw`, `--filter <pattern>`, and `--json`). Set `METRICS_AUTH_TOKEN` in `deploy/.env` to protect `/metrics` with Bearer authentication.

---

## 🛠️ Common Troubleshooting Scenarios

### 1. Docker Socket / Proxy Permission Errors
**Symptom**: `EACCES: permission denied` on `/var/run/docker.sock` or `docker-proxy` connection errors.
**Solution**: In Compose deployments, `runner` connects to `tecnativa/docker-socket-proxy` via `DOCKER_HOST=tcp://docker-proxy:2375` rather than mounting the raw socket. Ensure `docker-proxy` is healthy and your host user belongs to the `docker` group:
```bash
sudo usermod -aG docker $USER
newgrp docker
```

### 2. Pipeline YAML Validation Errors
**Symptom**: `invalid_pipeline_yaml` HTTP 400 when triggering a run.
**Solution**: OdinRun validates `.odinrun.yml` against `@odinrun/shared` before queuing runs. Check the line and column number returned in the error message for missing stage fields, invalid `env` values, missing `depends_on` targets, or dependency cycles.

### 3. Ollama Cannot Connect from Docker
**Symptom**: `FetchError: ECONNREFUSED 127.0.0.1:11434`
**Solution**: By default, Ollama binds to `localhost`. When OdinRun runs in Docker, bind Ollama to `0.0.0.0:11434` and configure `OLLAMA_API_URL=http://host.docker.internal:11434/api/chat` in `deploy/.env` or via `pos settings set`.

### 4. Running Diagnostics (`pos doctor`)
```bash
pos doctor
./odinrun doctor
```
The doctor command checks API reachability, database health, queue status, active runners, and GitHub App configuration.
