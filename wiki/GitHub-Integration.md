# GitHub Integration Guide

OdinRun connects to GitHub repositories via **GitHub Webhooks**, **Personal Access Tokens (PAT)**, **SSH Deploy Keys**, or **GitHub Apps**.

---

## 🔔 Setting Up GitHub Webhooks

Webhooks notify OdinRun immediately when code is pushed or a Pull Request is opened.

1. Go to your GitHub repository → **Settings** → **Webhooks** → **Add webhook**.
2. **Payload URL**: `http://<your-odinrun-host>:3001/api/webhooks/github`
3. **Content type**: `application/json`
4. **Secret**: Enter the value configured for `GITHUB_WEBHOOK_SECRET` in your `deploy/.env` file.
5. **Events**: Select **Push** and **Pull requests** (or **Send me everything**).

Or let the CLI auto-configure the webhook when adding a repository:

```bash
pos pipelines add owner/repo --webhook-url http://<host>:3001/api/webhooks/github --auto-webhook
```

---

## 🔑 Personal Access Token (PAT) & Deploy Key Setup

To allow OdinRun to clone private repositories and fetch `.odinrun.yml` definitions:

1. Create a GitHub Personal Access Token with `repo` access.
2. Store it encrypted in OdinRun settings from the CLI:
   ```bash
   pos settings set github_pat ghp_your_token_here
   ```
3. Alternatively, store a per-pipeline or global `DEPLOY_KEY` / `SSH_PRIVATE_KEY` secret:
   ```bash
   pos pipelines secrets set owner/repo DEPLOY_KEY "$(cat ~/.ssh/odinrun_deploy_key)"
   ```

> **Security Note:** During repository cloning, OdinRun injects PATs via an ephemeral `0700` `GIT_ASKPASS` script and deploy keys via a `0600` file on `tmpfs` (`/dev/shm` when available), wiping them immediately in a `finally` block so credentials are never written to `.git/config`.

---

## 🤖 GitHub App Integration (Advanced)

For organization-wide integration without personal tokens:

1. Create a GitHub App in your GitHub Organization settings.
2. Grant **Repository contents (Read)** and **Webhooks (Read & Write)** permissions.
3. Download the Private Key file (`.pem`).
4. Set `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, and `GITHUB_APP_INSTALLATION_ID` in `deploy/.env`.
