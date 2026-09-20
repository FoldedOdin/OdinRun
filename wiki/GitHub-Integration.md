# GitHub Integration Guide

OdinRun seamlessly connects to GitHub repositories via **GitHub Webhooks**, **Personal Access Tokens (PAT)**, or **GitHub Apps**.

---

## 🔔 Setting Up GitHub Webhooks

Webhooks notify OdinRun instantly when code is pushed or a Pull Request is opened.

1. Go to your GitHub repository $\rightarrow$ **Settings** $\rightarrow$ **Webhooks** $\rightarrow$ **Add webhook**.
2. **Payload URL**: `http://<your-odinrun-host>:3001/api/webhooks/github`
3. **Content type**: `application/json`
4. **Secret**: Enter the value configured for `GITHUB_WEBHOOK_SECRET` in your `deploy/.env` file.
5. **Events**: Select **Just the push event** or **Send me everything**.

---

## 🔑 Personal Access Token (PAT) Setup

To allow OdinRun to poll private repositories and fetch pipeline definitions directly:

1. Create a GitHub Personal Access Token with `repo` read access.
2. In OdinRun UI, go to **Settings** $\rightarrow$ **GitHub Configuration**.
3. Paste your Personal Access Token.

---

## 🤖 GitHub App Integration (Advanced)

For organization-wide integration without using personal accounts:

1. Create a GitHub App in your GitHub Organization settings.
2. Grant permissions for **Repository contents (Read)** and **Webhooks (Read & Write)**.
3. Download the Private Key file (`.pem`).
4. Set `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY_PATH`, and `GITHUB_APP_INSTALLATION_ID` in `deploy/.env`.
