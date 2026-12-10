# My First Azure VM Deployment

[![CI](https://github.com/hamid-rehman-X6/azure-vm-health-check/actions/workflows/ci.yml/badge.svg)](https://github.com/hamid-rehman-X6/azure-vm-health-check/actions/workflows/ci.yml)
[![Deploy to Azure VM](https://github.com/hamid-rehman-X6/azure-vm-health-check/actions/workflows/cd.yml/badge.svg)](https://github.com/hamid-rehman-X6/azure-vm-health-check/actions/workflows/cd.yml)

**My first project deployed on an Azure Virtual Machine:** a Vite + TypeScript frontend connected to a Node.js + TypeScript health API.

This project documents my first hands-on deployment of a full-stack application to an Ubuntu VM on Microsoft Azure. Nginx serves the frontend and proxies API requests to a Node.js backend, while systemd keeps the backend running after SSH disconnects and starts it automatically after a reboot.

## Tech stack

- **Frontend:** Vite, TypeScript, HTML, CSS
- **Backend:** Node.js, TypeScript, native HTTP server
- **Hosting:** Microsoft Azure Virtual Machine, Ubuntu Server 24.04 LTS
- **Web server:** Nginx
- **Process management:** systemd

## Run locally

Use Node.js 22.12 or newer. The `.nvmrc` file selects the Node.js 22 release line.

```bash
git clone https://github.com/hamid-rehman-X6/azure-vm-health-check.git
cd azure-vm-health-check
npm install
npm run dev
```

Open **http://127.0.0.1:5173** and click **Check health**.

- Frontend: `http://127.0.0.1:5173`
- Backend: `http://127.0.0.1:3000/api/health`
- The root development command starts both applications together.
- Vite proxies frontend `/api` requests to the backend during local development.
- Press `Ctrl+C` to stop the development servers.

## Features

- Check backend health with one click.
- Display service status, HTTP result, browser response time, and backend uptime.
- Inspect the JSON response in an expandable panel.
- Handle loading states, failed requests, invalid responses, and a 10-second timeout.
- Use a responsive interface with keyboard focus and screen reader announcements.

The UI measures the time from starting the browser request to receiving the response body. The API's `responseTimeMs` measures processing inside the health handler. The health endpoint reports the Node.js process's liveness.

## Health API

```http
GET /api/health
```

Example response; timings and timestamps change on each request:

```json
{
  "status": "healthy",
  "service": "azure-health-api",
  "timestamp": "2026-12-10T16:26:18.018Z",
  "uptimeSeconds": 194,
  "responseTimeMs": 0.34
}
```

The API supports `GET` and `HEAD`, returns `404` for unknown routes, and returns `405` for unsupported health-endpoint methods.

## Structure

```text
frontend/             Vite + TypeScript interface
backend/src/          Node.js + TypeScript health API
backend/test/         API integration tests
deploy/               Nginx and systemd configurations
```

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the frontend and backend together |
| `npm run check` | Run TypeScript checks in both workspaces |
| `npm run build` | Build `frontend/dist` and `backend/dist` |
| `npm test` | Test the API contract, unknown routes, methods, and HEAD requests |
| `npm start` | Start the built backend; build it first |

In production, Nginx serves the frontend build and forwards `/api/` requests to the backend. `npm start` starts only the backend.

## Configuration

The backend optionally reads `backend/.env`; use `backend/.env.example` as a reference. Defaults are `HOST=127.0.0.1` and `PORT=3000`. If the local backend port changes, update the proxy in `frontend/vite.config.ts` too.

The production service uses the environment values defined in `deploy/azure-health.service`.

## Azure VM deployment

```text
Browser
  -> Azure VM public address, HTTP port 80
  -> Nginx
       -> Frontend build: /var/www/azure-health
       -> /api/ requests: Node.js at 127.0.0.1:3000
```

Deployment configuration is included in this repository:

| File | Purpose |
| --- | --- |
| `deploy/nginx.conf` | Serve the frontend and proxy `/api/` requests |
| `deploy/azure-health.service` | Run the backend as a dedicated Linux user, restart it after failure, and start it at boot when enabled |

The deployment process is to build both workspaces on the VM, copy the compiled backend to `/opt/azure-health/backend`, copy the frontend build to `/var/www/azure-health`, and install the supplied Nginx and systemd configurations.

The initial deployment uses HTTP. HTTPS requires additional TLS configuration.

## What I learned

- Provision an Ubuntu virtual machine and find an available VM size and region.
- Connect with SSH keys and fix Windows private-key permissions.
- Transfer source files with SCP and build the project on Linux.
- Configure Nginx as a web server and reverse proxy.
- Keep a Node.js application running with systemd.
- Debug local proxy failures and verify the deployed API with curl and browser network tools.

## Verification

The [CI workflow](.github/workflows/ci.yml) runs on every push, on pull requests targeting `main`, and when started manually from the repository's Actions tab. It uses Ubuntu 24.04 and the Node.js version in `.nvmrc` to install dependencies with `npm ci`, then run:

```bash
npm run check
npm test
npm run build
```

These checks passed for the initial deployment. The deployed interface also returned a healthy status and HTTP 200 during the Azure VM verification.

CI checks the source code on GitHub-hosted runners.

## Continuous deployment setup

The [CD workflow](.github/workflows/cd.yml) deploys successful push-triggered CI runs from `main`. It can also be started manually for the latest main commit after that commit passes CI. Deployment remains disabled until the repository variable `AZURE_CD_ENABLED` is set to `true`.

Authentication uses Azure OIDC and the VM's Run Command agent. The deployment uses the exact tested commit, builds as the normal `azureuser` account, copies the output into the existing production directories, restarts the backend, and checks both the backend and Nginx health endpoints. If a failure happens after production files change, it attempts to restore the previous build. The application can briefly restart during deployment.

The workflow does not change the VM's SSH rules or its existing Nginx/systemd configuration. The VM must be running and its initial manual deployment must already be working. Its agent needs outbound Azure access, and the VM needs access to GitHub and npm for the download/build.

One-time Azure setup, in **Azure Cloud Shell (Bash)** after selecting the intended subscription:

```bash
git clone https://github.com/hamid-rehman-X6/azure-vm-health-check.git azure-health-cd-setup
cd azure-health-cd-setup
bash deploy/setup-azure-cd.sh YOUR_RESOURCE_GROUP YOUR_VM_NAME
```

Review the setup script before running it. It creates/reuses a dedicated Entra application and service principal, assigns `Virtual Machine Contributor` at the specific VM resource scope, and adds a federated credential for this repository's `production` environment. This permits deployment commands on that VM. It creates no client password or SSH key. The account running setup needs permission to register an application and assign the VM-scoped role.

The checked-in federated subject uses this repository's immutable owner/repository IDs. A fork, rename, or transfer needs a matching trust configuration for its actual OIDC subject.

Configure GitHub **Settings > Environments > production** to allow deployments from the `main` branch only, and add these environment secrets from the setup output:

- `AZURE_CLIENT_ID`
- `AZURE_TENANT_ID`
- `AZURE_SUBSCRIPTION_ID`

Configure these **repository Actions variables**:

| Variable | Value |
| --- | --- |
| `AZURE_RESOURCE_GROUP` | Your existing resource group |
| `AZURE_VM_NAME` | Your existing VM name |
| `AZURE_CD_ENABLED` | `true`, only after completing the Azure and GitHub configuration |

Then run **Actions > Deploy to Azure VM > Run workflow**, select `main`, and inspect the deployment result. Automatic deployments run after subsequent successful CI pushes to `main`. To stop new deployments, set `AZURE_CD_ENABLED` to `false`; a Run Command already executing on the VM continues to completion.
