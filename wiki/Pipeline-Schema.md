# Pipeline Configuration & Schema

OdinRun pipelines are defined in YAML at the root of your repository and validated against `@odinrun/shared` with line-accurate error reporting before dispatch. OdinRun supports `.odinrun.yml` (recommended) and `.pipelineos.yml` (legacy compatibility), as well as GitHub Actions `jobs` syntax fallback.

---

## 📁 Supported Filenames

OdinRun checks candidate filenames at the repository root in priority order:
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
    cache:
      key: npm-deps
      paths:
        - node_modules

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
    artifacts:
      - coverage/**/*.xml
      - dist/*.js
```

---

## 📖 Top-Level Fields

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | String | No | Human-readable name for the pipeline |
| `repository` | String | No | Optional repository slug |
| `on` | List<String> | No | Trigger events (`push`, `pull_request`) |
| `stages` | List<Object> | Yes* | Array of stage execution steps (*or `jobs` mapping for GitHub Actions syntax) |

---

## ⚙️ Stage Configuration Fields

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | String | Yes | Unique stage identifier within the pipeline |
| `image` | String | Yes | Docker image for the stage container |
| `run` | String | Yes | Shell command or multi-line script executed in `/workspace` |
| `depends_on` | List<String> | No | Upstream stage names (validated for missing references and cycles) |
| `env` | Record<String, String> | No | String environment variables passed into the stage container |
| `timeout_minutes` | Positive Int | No | Execution timeout before container termination |
| `artifacts` | List<String> | No | Relative file paths or glob patterns uploaded after stage success |
| `cache` | Object | No | `{ key, paths }` (persistent volume per repo/branch/key) or `{ volume, mountPath }` |

---

## 🔀 Topological DAG Execution & Caching

* **DAG Validation**: `@odinrun/shared` checks for duplicate stage names, missing `depends_on` targets, circular dependencies, and invalid `env` types with line and column numbers.
* **Persistent Cache Volumes**: By default (`PERSISTENT_CACHE_VOLUMES=true`), stage `cache` mounts deterministic Docker named volumes (`odinrun-cache-<sha256>`) scoped to repository, branch, and key so dependencies persist across runs.
* **Artifact Globbing**: Patterns in `artifacts` are resolved inside `/workspace` (blocking `..` traversal) and archived automatically to Local or S3/MinIO storage.
