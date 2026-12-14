# Security Policy

## Supported Versions

OdinRun is in active development. Security fixes are provided for:

- **`master` / latest release (`v2.0.0+`)** only

If you are running an older commit or release, please upgrade first.

## Reporting a Vulnerability

Please **do not** open a public GitHub Issue for security-sensitive reports.

Instead, use one of the following:

- **GitHub Private Vulnerability Reporting** (preferred), if enabled on `FoldedOdin/OdinRun`
- Contact the repository maintainers privately via the contact details listed on GitHub

When reporting, include:

- A clear description of the vulnerability and potential impact
- Steps to reproduce (PoC if available)
- Affected components (`api`, `runner`, `cli`, `shared`, `deploy`)
- Any relevant logs or configuration snippets **with all secrets redacted**

## Disclosure Process

We aim to:

- Acknowledge receipt within **7 days**
- Provide a remediation plan or fix timeline as soon as possible
- Publish a fix and release notes once the issue is resolved

## Security Architecture & Notes

- **Docker Socket Isolation**: In Compose deployments (`docker-compose.yml` and `deploy/docker-compose.advanced.yml`), `runner` never mounts `/var/run/docker.sock` directly. It communicates through `tecnativa/docker-socket-proxy` (`DOCKER_HOST=tcp://docker-proxy:2375`) with restricted endpoints (`EXEC=0`, `AUTH=0`, `SECRETS=0`, `SWARM=0`, `SYSTEM=0`).
- **Container Hardening & Bind-Mount Guards**: `runner` validates all bind mounts via `validateBindMounts` to block sensitive host paths (`/etc`, `/root`, `/var/run/docker.sock`, `/.ssh`, `/proc`, `/sys`, `/dev`, `/run/secrets`) and enforces `no-new-privileges:true` and `CapDrop: ALL` on stage containers by default (`CONTAINER_HARDENING=true`).
- **Ephemeral Git Credentials**: `GITHUB_PAT` is injected through an ephemeral `0700` `GIT_ASKPASS` script and SSH deploy keys (`DEPLOY_KEY` / `SSH_PRIVATE_KEY`) through a `0600` file on `tmpfs` (`/dev/shm` when available), then wiped in a `finally` block so credentials are never persisted into `.git/config`.
- **Log & Stream Redaction**: Pino loggers configure redaction paths for tokens/keys/headers, and `SecretRedactor` scrubs secret patterns before logs are written to disk/S3, streamed via SSE/WebSockets, or sent to AI diagnosis providers.
- **Webhooks & Internal APIs**: GitHub webhook ingress verifies `x-hub-signature-256` with `GITHUB_WEBHOOK_SECRET`. Internal runner ↔ API routes require `INTERNAL_API_KEY` (`x-internal-api-key`), and `GET /metrics` can optionally be protected with `METRICS_AUTH_TOKEN`.
- **No Committed Secrets**: Never commit `.env`, `deploy/.env`, PATs, private keys, or API keys.
