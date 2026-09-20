# Welcome to the OdinRun Wiki

**OdinRun** is a self-hosted, container-native CI/CD runtime built for high visibility, automated failure diagnosis, and intelligent pipeline remediation.

---

## 🚀 Quick Sitemap

| Section | Description |
|---|---|
| 📖 **[Getting Started](Getting-Started)** | Installation, Setup Wizard, and Docker Compose modes |
| 📝 **[Pipeline Schema](Pipeline-Schema)** | `.odinrun.yml` and `.pipelineos.yml` YAML syntax reference |
| 🏗️ **[Architecture & Design](Architecture-&-Design)** | Core components: API, Runner Fleet, Telemetry, and Adapters |
| 🔗 **[GitHub Integration](GitHub-Integration)** | Configuring Webhooks, PATs, and GitHub App credentials |
| 🤖 **[AI & Auto-Remediation](AI-&-Auto-Remediation)** | Setting up Ollama / OpenAI failure diagnosis and auto-retry rules |
| 🛠️ **[CLI Reference](CLI-Reference)** | Usage guide for `./odinrun` (`start`, `advanced`, `stop`, `doctor`) |
| ❓ **[Troubleshooting & FAQs](Troubleshooting-&-FAQs)** | Common issues, health checks, and debugging tips |

---

## ✨ Key Features at a Glance

* **Container-Native Execution**: Run every stage in isolated Docker containers with live streaming stdout/stderr logs.
* **Dual Pipeline Config Support**: Native support for `.odinrun.yml` with backward compatibility for `.pipelineos.yml`.
* **Real-Time Telemetry**: Live CPU & Memory utilization metrics pushed directly via WebSockets to a modern React dashboard.
* **AI Failure Diagnoses**: Automated root cause analysis using local **Ollama** models or **OpenAI**.
* **Self-Healing Rule Engine**: Define automated remediation rules for pattern-matched pipeline failures.
* **Flexible Storage Adapters**: Works out-of-the-box with **SQLite & In-Memory Queues** (Simple Mode) or scales to **MongoDB & Redis** (Advanced Mode).
