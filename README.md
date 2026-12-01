# PilotPenguin-Highlighters (PenguinCut Fork) — Self-Hosted AI Video Auto-Clipper

An in-browser AI video highlight clipper and studio editor that analyzes raw footage, selects the best moments, syncs cuts to music beats, generates alternate edits, and exports MP4s directly in your browser using WebCodecs hardware acceleration.

> **App folder:** `PilotPenguin-Highlighters/` (renamed from the original monorepo's `reportist-video/`).

---

## Attribution & Fork Deviation

### Original Source
This project is derived from **PenguinCut** ([penguincut.com](https://penguincut.com)), originally developed as the `reportist-video/` app inside the **Seedtick** monorepo and sourced from [`EoUReDIt/PenguinCut`](https://github.com/EoUReDIt/PenguinCut). Full credit for the original browser studio architecture, WebCodecs export pipeline, and initial design goes to the original authors.

### How This Version Deviates
This repository has been intentionally refactored into a **standalone, self-hostable AI auto-clipper** focused on home-lab and personal creative workflows:

- **Standalone workspace isolation:** Permanently removed 652 unrelated monorepo files (`reportist-admin`, `reportist-analyzer`, `reportist-ai-gateway`, `reportist-chat`, `reportist-game`, and stock-screening docs; see [`docs/changelog/deleted-files.md`](docs/changelog/deleted-files.md)).
- **Self-hosted & local AI support:** Added bring-your-own-key (BYOK) direct provider routing, local **Ollama** vision model support, an optional hosted gateway toggle, and removed hardcoded client gateway secrets.
- **Upgraded auto-clipping pipeline:** Added adjustable target video length (`30s`–`3m`), shot-boundary snapping, speech-safe cuts, two-pass adaptive frame sampling, cross-video highlight budgeting, **Clipping Prompt** steering, **Music-Assisted Clipping** (on-device beat/peak snapping), a **4-Seed Variation Pool** (`Regenerate` + slots `1–4`), and a live ETA progress bar.
- **UX & localization polish:** Full English Studio translation, export-blocked inline guidance, AI unique title/caption regeneration, and home-lab deployment tooling (`docker-compose.yml`, `scripts/precheck.sh`, `scripts/precheck.ps1`).

---

## Before Every Run or Deploy: Run the Precheck Script

Run the preflight checker **before starting Docker or clicking Deploy in Coolify**. It checks Docker, WSL2 integration, Coolify containers/proxy, ports, disk space, RAM, `docker-compose.yml`, build files, registry access, and optional Ollama vision models—and gives plain-English fix hints for any `[FAIL]` or `[WARN]` item.

### Linux / WSL2 / Git Bash (`scripts/precheck.sh`)
```bash
# Local machine or WSL2 (checks localhost:8000 by default)
bash scripts/precheck.sh

# If Coolify runs on another home-lab server on your LAN:
bash scripts/precheck.sh --coolify-url http://192.168.1.50:8000

# Also check a home-lab Ollama server:
bash scripts/precheck.sh --coolify-url http://192.168.1.50:8000 --ollama-url http://192.168.1.50:11434
```

### Windows PowerShell (`scripts/precheck.ps1`)
```powershell
# Interactive (prompts for Coolify URL if needed)
.\scripts\precheck.ps1

# Check a remote Linux Coolify server directly from Windows (with optional SSH inspection):
.\scripts\precheck.ps1 -CoolifyUrl http://192.168.1.50:8000 -SshHost root@192.168.1.50
```

**WSL tip:** If `scripts/precheck.sh` reports Docker is unreachable inside WSL2, open **Docker Desktop on Windows → Settings → Resources → WSL Integration**, toggle ON your Linux distro, and click **Apply & Restart**.

---

## Recommended Deployment Tools

| Tool | Best For | Why It's Recommended |
| :--- | :--- | :--- |
| **[Coolify](https://coolify.io)** *(Recommended GUI)* | Home-lab servers (visual web dashboard) | Point-and-click Git deploys, automatic rebuilds on push, built-in HTTPS proxy, and a **1-click Ollama template** in the same UI. |
| **Docker + Docker Compose** (`docker-compose.yml`) | Fast local or LAN self-hosting | Single command (`docker compose up -d --build`) with an optional built-in Ollama profile—also works in **Dockge** and **Portainer**. |
| **[Dokploy](https://dokploy.com)** | Alternative visual home-lab GUI | Similar to Coolify with a lighter interface; supports Dockerfile deploys (`/PilotPenguin-Highlighters`) and Docker Compose. |

---

## Option 1: Deploy with Coolify (Visual GUI — Recommended)

1. Run `bash scripts/precheck.sh` (or `.\scripts\precheck.ps1`) and resolve any `[FAIL]` items.
2. In your Coolify dashboard, click **+ New Resource → Application → Git Repository** and pick this repository & branch.
3. Fill in these 6 fields:
   - **Build Pack:** `Dockerfile`
   - **Base Directory:** `/PilotPenguin-Highlighters`
   - **Dockerfile Location:** `/Dockerfile`
   - **Ports Exposes:** `80`
   - **Health Check Path:** `/` *(Port `80`)*
   - **Domains:** your home-lab domain or LAN URL
4. Click **Deploy**, then open `/studio` (e.g., `http://your-host/studio`).

*You don't need to configure API keys as environment variables if you plan to use **BYOK** or **Ollama**—you can set those inside PenguinCut's Studio Settings UI.* For detailed Coolify notes, see [`docs/architecture/coolify.md`](docs/architecture/coolify.md).

---

## Option 2: How to Use `docker-compose.yml`

`docker-compose.yml` at the repository root builds and runs PenguinCut in a clean nginx container, with an **optional Ollama service** you can turn on whenever you want private local AI.

### 1. Start PenguinCut Only
```bash
docker compose up -d --build
```
Open **`http://localhost:8080/studio`** in your browser.

### 2. Start PenguinCut + Local Ollama Together
```bash
docker compose --profile ollama up -d --build
```
Then pull a vision model once (required for analyzing video frames):
```bash
docker compose exec ollama ollama pull qwen2.5vl:7b
```
The compose file automatically sets `OLLAMA_ORIGINS=*` so your browser can connect to `http://<your-host>:11434` inside PenguinCut **Settings → AI Backend → Local (Ollama)**.

### 3. Common `docker-compose.yml` Commands
- **Change the port** (if `8080` is taken):
  ```bash
  PENGUINCUT_PORT=8088 docker compose up -d
  ```
- **Rebuild after pulling new code:**
  ```bash
  git pull && docker compose up -d --build
  ```
- **Check live logs:**
  ```bash
  docker compose logs -f penguincut
  ```
- **Stop containers (keeps downloaded Ollama models safe):**
  ```bash
  docker compose --profile ollama down
  ```
- **Use inside Coolify / Dockge / Portainer:** Choose **Docker Compose** as the build/stack type and point it at `/docker-compose.yml`.

---

## Local Development (Without Docker)

```bash
npm install
npm run dev                 # Starts Vite dev server on http://localhost:3000/studio
npm run typecheck           # TypeScript verification
npm run verify:highlights   # Deterministic clipping, beat-sync & seed-pool checks
npm run build               # Production build
```

For architecture notes, proposals, and change history, see [`docs/README.md`](docs/README.md) and [`HANDOFF.md`](HANDOFF.md).
