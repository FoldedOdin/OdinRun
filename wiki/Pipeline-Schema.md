# Pipeline Configuration & Schema

OdinRun pipelines are defined in YAML format placed at the root of your repository. OdinRun supports both `.odinrun.yml` (recommended) and `.pipelineos.yml` (for legacy compatibility).

---

## 📁 Supported Filenames

OdinRun checks candidate filenames at the repository root in the following priority order:
1. `.odinrun.yml`
2. `.odinrun.yaml`
3. `.pipelineos.yml`
4. `.pipelineos.yaml`

---

## 📝 Example Configuration

```yaml
name: "CI Build & Test Pipeline"
on:
  - push
  - pull_request

stages:
  - name: install
    image: node:20-alpine
    run: npm ci
    timeout_minutes: 5

  - name: lint
    image: node:20-alpine
    run: npm run lint
    depends_on:
      - install

  - name: test
    image: node:20-alpine
    run: npm test
    depends_on:
      - install
    env:
      NODE_ENV: test
      CI: "true"
```

---

## 📖 Top-Level Fields

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | String | No | Human-readable name for the pipeline |
| `on` | List<String> | No | Trigger events (e.g. `push`, `pull_request`) |
| `stages` | List<Object> | Yes | Array of stage execution steps |

---

## ⚙️ Stage Configuration Fields

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | String | Yes | Unique identifier for the stage within the pipeline |
| `image` | String | Yes | Docker image to execute the stage in (e.g. `node:20-alpine`, `python:3.11-slim`) |
| `run` | String | Yes | Shell script or command string executed inside the stage container |
| `depends_on` | List<String> | No | List of stage names that must complete successfully before this stage begins (DAG execution) |
| `env` | Key-Value Object | No | Environment variables passed into the stage container |
| `timeout_minutes` | Number | No | Maximum execution time in minutes before stage times out |

---

## 🔀 Topological DAG Execution

OdinRun automatically resolves stage dependencies into a Directed Acyclic Graph (DAG). Stages with no `depends_on` run in parallel. Dependent stages wait for all ancestor stages to complete cleanly.
