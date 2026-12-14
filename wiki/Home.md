# Welcome to the OdinRun Wiki

**OdinRun** is a self-hosted, container-native, CLI-first CI/CD runtime built for isolated execution, Prometheus observability, automated failure diagnosis, and intelligent pipeline remediation.

---

## 🚀 Quick Sitemap

| Section | Description |
|---|---|
| 📖 **[Getting Started](Getting-Started)** | Installation, CLI onboarding, and Simple vs. Advanced Compose modes |
| 📝 **[Pipeline Schema](Pipeline-Schema)** | `.odinrun.yml` / `.pipelineos.yml` syntax, caches, artifacts, and validation |
| 🏗️ **[Architecture & Design](Architecture-&-Design)** | Core services, socket proxy isolation, event bus, Prometheus `/metrics`, and adapters |
| 🔗 **[GitHub Integration](GitHub-Integration)** | Configuring Webhooks, PATs, deploy keys, and GitHub App credentials |
| 🤖 **[AI & Auto-Remediation](AI-&-Auto-Remediation)** | Log preprocessing, Ollama / OpenAI diagnosis, and CLI auto-retry rules |
| 🛠️ **[CLI Reference](CLI-Reference)** | Complete command reference for `pos` and `./odinrun` |
| ❓ **[Troubleshooting & FAQs](Troubleshooting-&-FAQs)** | Common issues, health checks, and debugging tips |

---

## ✨ Key Features at a Glance

* **Headless CLI-First Control Plane**: Manage pipelines, secrets, runs, live logs, metrics, and remediation rules directly via `pos` / `./odinrun`.
* **Socket-Proxy Container Isolation**: Runner communicates with Docker via `tecnativa/docker-socket-proxy` (`DOCKER_HOST=tcp://docker-proxy:2375`) with bind-mount path validation, `CapDrop: ALL`, and `no-new-privileges`.
* **Resilient Simple & Advanced Modes**: Simple Mode persists runs in SQLite with a durable `webhook_jobs` queue and startup orphan container reconciliation; Advanced Mode scales with MongoDB, Redis/BullMQ, and Jaeger.
* **Event Bus Enrichment & Prometheus**: Enriched domain events feed `PrometheusSink` and `GET /metrics` (inspectable via `pos metrics`).
* **Resumable Live Log Streaming**: Offset-indexed log ring buffer (`?fromOffset=` / `Last-Event-ID`) with automatic secret redaction before persistence and streaming.
* **AI Failure Diagnosis & Auto-Remediation**: Preprocesses logs (ANSI stripping + `Error:`/`FATAL` extraction + ~150-line tail) before querying local **Ollama** or **OpenAI**.
