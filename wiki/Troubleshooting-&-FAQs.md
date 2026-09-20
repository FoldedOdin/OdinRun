# Troubleshooting & FAQs

Find answers to common operational questions and troubleshooting steps for OdinRun.

---

## ❓ Frequently Asked Questions

### Q: Does OdinRun collect telemetry or send my code to third-party servers?
**No.** OdinRun is 100% self-hosted open-source software. All code, secrets, pipeline definitions, and logs stay entirely on your infrastructure. If you use local **Ollama** for AI diagnosis, AI processing also stays 100% local.

### Q: Which YAML filename should I use?
OdinRun checks for `.odinrun.yml`, `.odinrun.yaml`, `.pipelineos.yml`, and `.pipelineos.yaml` in that order. We recommend using `.odinrun.yml` for new repositories.

---

## 🛠️ Common Troubleshooting Scenarios

### 1. Docker Socket Permission Errors
**Symptom**: `EACCES: permission denied, access '/var/run/docker.sock'`
**Solution**: Ensure your user belongs to the `docker` user group:
```bash
sudo usermod -aG docker $USER
newgrp docker
```

### 2. Ollama Cannot Connect from Docker
**Symptom**: `FetchError: ECONNREFUSED 127.0.0.1:11434`
**Solution**: By default, Ollama binds to `localhost`. If OdinRun is running inside a Docker container, update Ollama host binding:
```bash
export OLLAMA_HOST=0.0.0.0:11434
```
In OdinRun Settings, set Ollama URL to `http://host.docker.internal:11434` or your host's local network IP.

### 3. Running `odinrun doctor`
If you encounter unexpected runtime issues, run:
```bash
./odinrun doctor
```
The doctor command will output diagnostic information detailing exact host capability failures.
