#!/usr/bin/env bash
# ==============================================================================
# PenguinCut + Coolify Home-Lab Precheck Script (Linux / WSL1 & WSL2 / Git Bash)
#
# Beginner-friendly preflight checker to run before starting or deploying
# PenguinCut (PilotPenguin-Highlighters) with Docker, Docker Compose, or Coolify.
# Checks WSL integration, Docker, Coolify, reverse proxy, ports, disk/RAM,
# docker-compose.yml, Dockerfile/nginx config, Git status, registries, and
# optional Ollama vision models — with plain-English fix hints for every issue.
#
# Usage:
#   bash scripts/precheck.sh
#   bash scripts/precheck.sh --coolify-url http://192.168.1.50:8000
#   bash scripts/precheck.sh --coolify-url http://192.168.1.50:8000 --ollama-url http://192.168.1.50:11434
# ==============================================================================

set -u

COOLIFY_URL="${COOLIFY_URL:-http://localhost:8000}"
OLLAMA_URL="${OLLAMA_URL:-http://localhost:11434}"

while [ $# -gt 0 ]; do
  case "$1" in
    --coolify-url)
      COOLIFY_URL="${2:-$COOLIFY_URL}"; shift 2 ;;
    --ollama-url)
      OLLAMA_URL="${2:-$OLLAMA_URL}"; shift 2 ;;
    -h|--help)
      echo "Usage: bash scripts/precheck.sh [--coolify-url URL] [--ollama-url URL]"
      exit 0 ;;
    *)
      shift ;;
  esac
done

COOLIFY_URL="${COOLIFY_URL%/}"
OLLAMA_URL="${OLLAMA_URL%/}"

# Detect WSL (WSL1 / WSL2)
IS_WSL=0
WSL_VERSION=""
if grep -qiE "microsoft|wsl" /proc/version /proc/sys/kernel/osrelease 2>/dev/null; then
  IS_WSL=1
  if grep -qi "WSL2" /proc/sys/kernel/osrelease 2>/dev/null || [ -d /run/WSL ]; then
    WSL_VERSION="WSL2"
  else
    WSL_VERSION="WSL1"
  fi
fi

# Detect whether Coolify URL points to a remote LAN host instead of localhost
IS_REMOTE_COOLIFY=0
if ! echo "$COOLIFY_URL" | grep -qE '^https?://(localhost|127\.0\.0\.1)(:|/|$)'; then
  IS_REMOTE_COOLIFY=1
fi

# Colors (disabled cleanly if not a TTY)
if [ -t 1 ]; then
  C_RESET='\033[0m'
  C_GREEN='\033[0;32m'
  C_YELLOW='\033[0;33m'
  C_RED='\033[0;31m'
  C_CYAN='\033[0;36m'
  C_MAGENTA='\033[0;35m'
  C_GRAY='\033[0;90m'
  C_BOLD='\033[1m'
else
  C_RESET=''; C_GREEN=''; C_YELLOW=''; C_RED=''; C_CYAN=''; C_MAGENTA=''; C_GRAY=''; C_BOLD=''
fi

PASS_COUNT=0
WARN_COUNT=0
FAIL_COUNT=0
HINTS=()

section() {
  echo ""
  echo -e "${C_CYAN}============================================================${C_RESET}"
  echo -e "${C_CYAN}  $1${C_RESET}"
  echo -e "${C_CYAN}============================================================${C_RESET}"
}

pass() {
  PASS_COUNT=$((PASS_COUNT + 1))
  echo -e "  ${C_GREEN}[PASS]${C_RESET} $1"
}

warn() {
  WARN_COUNT=$((WARN_COUNT + 1))
  echo -e "  ${C_YELLOW}[WARN]${C_RESET} $1"
  if [ -n "${2:-}" ]; then
    echo -e "         ${C_YELLOW}Hint:${C_RESET} $2"
    HINTS+=("[WARN] $1 -> $2")
  fi
}

fail() {
  FAIL_COUNT=$((FAIL_COUNT + 1))
  echo -e "  ${C_RED}[FAIL]${C_RESET} $1"
  if [ -n "${2:-}" ]; then
    echo -e "         ${C_MAGENTA}Fix :${C_RESET} $2"
    HINTS+=("[FAIL] $1 -> $2")
  fi
}

info() {
  echo -e "  ${C_GRAY}[INFO] $1${C_RESET}"
}

http_status() {
  local url="$1"
  if command -v curl >/dev/null 2>&1; then
    curl -sS -o /dev/null -w "%{http_code}" --max-time 5 "$url" 2>/dev/null || echo "000"
  elif command -v wget >/dev/null 2>&1; then
    wget -q --spider --timeout=5 "$url" 2>/dev/null && echo "200" || echo "000"
  else
    echo "NO_CLIENT"
  fi
}

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
if [ ! -f "$REPO_ROOT/PilotPenguin-Highlighters/Dockerfile" ] && [ -f "./PilotPenguin-Highlighters/Dockerfile" ]; then
  REPO_ROOT="$(pwd)"
fi

echo ""
echo -e "  ${C_BOLD}PenguinCut Home-Lab Precheck (Coolify + Docker + WSL)${C_RESET}"
echo "  -----------------------------------------------------"
info "Repo root  : $REPO_ROOT"
info "Coolify URL: $COOLIFY_URL"
info "Ollama URL : $OLLAMA_URL"
if [ "$IS_WSL" -eq 1 ]; then
  info "Environment: Windows Subsystem for Linux ($WSL_VERSION)"
else
  info "Environment: $(uname -s 2>/dev/null || echo 'Linux/Unix')"
fi

# ==============================================================================
# 0. WSL ENVIRONMENT CHECKS (ONLY WHEN RUNNING INSIDE WSL)
# ==============================================================================
if [ "$IS_WSL" -eq 1 ]; then
  section "0. WSL Environment Checks ($WSL_VERSION)"

  if [ "$WSL_VERSION" = "WSL1" ]; then
    fail "Running inside WSL1 (Docker Desktop & Coolify require WSL2)." \
      "Upgrade your distro in Windows PowerShell: wsl --set-version <DistroName> 2 (run 'wsl -l -v' to see the name)."
  else
    pass "Running inside WSL2 (Docker Desktop WSL integration supported)."
  fi

  # Check if repo lives on slow Windows NTFS mount (/mnt/c/...)
  if echo "$REPO_ROOT" | grep -qE '^/mnt/[a-zA-Z]/'; then
    warn "Repo is stored on a Windows drive ($REPO_ROOT)." \
      "Docker builds and 'npm ci' are much faster inside the Linux filesystem (e.g. ~/penguincut). It still works here, just slower."
  else
    pass "Repo is inside native WSL Linux filesystem ($REPO_ROOT) — fast Docker builds."
  fi

  # Check if systemd is active (helpful for Linux-native services inside WSL2)
  if [ -d /run/systemd/system ]; then
    pass "WSL2 systemd is enabled."
  else
    info "WSL2 systemd is off (fine if you use Docker Desktop on Windows or a remote Coolify server)."
  fi
fi

# ==============================================================================
# 1. DOCKER ENGINE, COMPOSE & RESOURCES
# ==============================================================================
section "1. Docker Engine, Compose & Server Resources"

DOCKER_OK=0
if command -v docker >/dev/null 2>&1; then
  DOCKER_VER_STR="$(docker --version 2>&1 || true)"
  if echo "$DOCKER_VER_STR" | grep -qi "could not be found in this WSL 2 distro"; then
    fail "Docker Desktop WSL2 integration is turned OFF for this distro." \
      "Open Docker Desktop on Windows -> Settings -> Resources -> WSL Integration -> toggle ON your distro -> Apply & Restart."
  else
    pass "Docker CLI installed: $DOCKER_VER_STR"
    if DOCKER_VER="$(docker info --format '{{.ServerVersion}}' 2>&1)"; then
      pass "Docker daemon is running (Engine $DOCKER_VER)."
      DOCKER_OK=1
    else
      if [ "$IS_WSL" -eq 1 ]; then
        if [ "$IS_REMOTE_COOLIFY" -eq 1 ]; then
          info "Local Docker Desktop is not running (okay if you only deploy to your remote Coolify server)."
        else
          fail "Docker daemon is NOT reachable from WSL." \
            "1) Open Docker Desktop on Windows and wait until it says Running. 2) Enable Settings -> Resources -> WSL Integration for this distro."
        fi
      elif echo "$DOCKER_VER" | grep -qi "permission denied"; then
        fail "Docker permission denied for user '$(whoami)'." \
          "Run: sudo usermod -aG docker \$USER && newgrp docker (or re-run this script with sudo)."
      else
        fail "Docker daemon is NOT running." \
          "On Linux run: sudo systemctl enable --now docker. On Windows/macOS, open Docker Desktop."
      fi
    fi

    if [ "$DOCKER_OK" -eq 1 ]; then
      if COMPOSE_VER="$(docker compose version 2>/dev/null)"; then
        pass "Docker Compose v2 available: $COMPOSE_VER"
      else
        fail "Docker Compose v2 plugin is missing." \
          "Install on Ubuntu/Debian: sudo apt-get update && sudo apt-get install -y docker-compose-plugin"
      fi
    fi
  fi
else
  if [ "$IS_REMOTE_COOLIFY" -eq 1 ]; then
    info "Docker is not installed locally (optional when deploying to a remote Coolify server at $COOLIFY_URL)."
  elif [ "$IS_WSL" -eq 1 ]; then
    fail "Docker is not available inside this WSL distro." \
      "Install Docker Desktop on Windows, then turn on Settings -> Resources -> WSL Integration for this distro."
  else
    fail "Docker is not installed on this machine." \
      "Install Docker + Coolify with: curl -fsSL https://cdn.coollabs.io/coolify/install.sh | sudo bash"
  fi
fi

# Free disk space
if command -v df >/dev/null 2>&1; then
  FREE_KB="$(df -Pk "$REPO_ROOT" 2>/dev/null | awk 'NR==2 {print $4}')"
  if [[ "${FREE_KB:-}" =~ ^[0-9]+$ ]]; then
    FREE_GB=$((FREE_KB / 1024 / 1024))
    if [ "$FREE_GB" -ge 5 ]; then
      pass "Free disk space: ~${FREE_GB} GB (5+ GB recommended)."
    else
      fail "Low disk space: ~${FREE_GB} GB free (need at least 5 GB for Node/nginx Docker builds)." \
        "Free space with: docker system prune -af (removes unused images/cache)."
    fi
  fi
fi

# RAM check (Linux / WSL)
if command -v free >/dev/null 2>&1; then
  RAM_MB="$(free -m 2>/dev/null | awk '/^Mem:/ {print $2}')"
  if [[ "${RAM_MB:-}" =~ ^[0-9]+$ ]]; then
    if [ "$RAM_MB" -ge 2048 ]; then
      pass "Available RAM: ${RAM_MB} MB (2048+ MB recommended for Vite builds)."
    else
      warn "Available RAM is ${RAM_MB} MB (Vite + TypeScript builds can spike near 1.5-2 GB)." \
        "Add a 2 GB swap file (or raise memory in C:\\Users\\<you>\\.wslconfig on WSL) if builds hit out-of-memory errors."
    fi
  fi
fi

# ==============================================================================
# 2. COOLIFY HEALTH & REVERSE PROXY
# ==============================================================================
section "2. Coolify Health & Reverse Proxy"

CODE="$(http_status "$COOLIFY_URL")"
if [ "$CODE" = "NO_CLIENT" ]; then
  warn "Neither curl nor wget is installed; skipped HTTP check for $COOLIFY_URL." \
    "Install curl: sudo apt-get update && sudo apt-get install -y curl"
elif [[ "$CODE" =~ ^[234][0-9][0-9]$ ]]; then
  pass "Coolify Web UI is reachable at $COOLIFY_URL (HTTP $CODE)."
else
  fail "Cannot reach Coolify Web UI at $COOLIFY_URL (HTTP $CODE)." \
    "Confirm Coolify is running and port 8000 is open (sudo ufw allow 8000/tcp). If Coolify is on another home-lab box, re-run: bash scripts/precheck.sh --coolify-url http://YOUR-SERVER-IP:8000"
fi

if [ "$DOCKER_OK" -eq 1 ]; then
  PS_OUT="$(docker ps --format '{{.Names}}|{{.Status}}' 2>/dev/null || true)"
  if echo "$PS_OUT" | grep -q '^coolify|'; then
    C_STATUS="$(echo "$PS_OUT" | grep '^coolify|' | head -n1 | cut -d'|' -f2)"
    pass "Coolify core container is running ($C_STATUS)."

    if echo "$PS_OUT" | grep -q '^coolify-proxy|'; then
      pass "Coolify reverse proxy ('coolify-proxy') is running."
    else
      fail "Coolify reverse proxy ('coolify-proxy') is NOT running!" \
        "Open Coolify UI -> Servers -> localhost -> Proxy -> click 'Start Proxy'."
    fi

    if echo "$PS_OUT" | grep -q '^coolify-db|' && echo "$PS_OUT" | grep -q '^coolify-redis|'; then
      pass "Coolify database ('coolify-db') and queue ('coolify-redis') are running."
    else
      warn "coolify-db or coolify-redis container is not running." \
        "Re-run the official Coolify install/repair script: curl -fsSL https://cdn.coollabs.io/coolify/install.sh | sudo bash"
    fi
  elif [ "$IS_REMOTE_COOLIFY" -eq 1 ]; then
    info "Skipped local Coolify container check (Coolify is running remotely at $COOLIFY_URL)."
  else
    fail "No running 'coolify' Docker container found on this machine." \
      "If Coolify is on another server, pass --coolify-url http://SERVER-IP:8000. Otherwise start Coolify: cd /data/coolify/source && docker compose up -d"
  fi
fi

# Ports 80 / 443 check (only meaningful on the local Coolify host)
if [ "$IS_REMOTE_COOLIFY" -eq 0 ] && command -v ss >/dev/null 2>&1; then
  PORTS="$(ss -tln 2>/dev/null || true)"
  if echo "$PORTS" | grep -qE ':80\s'; then
    pass "Port 80 (HTTP) is listening."
  else
    warn "Port 80 is not listening locally." \
      "Start Coolify Proxy in Coolify UI -> Servers -> Proxy -> Start Proxy (or ignore if using docker-compose.yml on port 8080)."
  fi
  if echo "$PORTS" | grep -qE ':443\s'; then
    pass "Port 443 (HTTPS) is listening."
  else
    info "Port 443 is not listening (fine for local HTTP LAN access; enable HTTPS domain in Coolify if needed)."
  fi
fi

# ==============================================================================
# 3. PENGUINCUT BUILD FILES, DOCKER-COMPOSE & GIT READINESS
# ==============================================================================
section "3. PenguinCut Build Files, docker-compose.yml & Git Readiness"

VIDEO_DIR="$REPO_ROOT/PilotPenguin-Highlighters"
for rel in "Dockerfile" "package.json" "package-lock.json" "nginx/default.conf.template"; do
  if [ -f "$VIDEO_DIR/$rel" ]; then
    pass "Found PilotPenguin-Highlighters/$rel."
  else
    fail "Missing PilotPenguin-Highlighters/$rel!" \
      "Run this script from inside the PenguinCut repository."
  fi
done

if [ -f "$REPO_ROOT/docker-compose.yml" ]; then
  pass "Found root docker-compose.yml."
  if [ "$DOCKER_OK" -eq 1 ]; then
    if docker compose -f "$REPO_ROOT/docker-compose.yml" config --quiet >/dev/null 2>&1; then
      pass "docker-compose.yml syntax validated cleanly with 'docker compose config'."
    else
      fail "docker-compose.yml failed 'docker compose config' validation." \
        "Run 'docker compose config' to see which line has a syntax error."
    fi
  fi
else
  warn "No root docker-compose.yml found." \
    "Coolify can still deploy using Build Pack: Dockerfile with Base Directory: /PilotPenguin-Highlighters."
fi

if [ -f "$VIDEO_DIR/Dockerfile" ]; then
  if grep -qE 'EXPOSE[[:space:]]+80' "$VIDEO_DIR/Dockerfile"; then
    pass "Dockerfile exposes port 80 (matches Coolify 'Ports Exposes: 80')."
  else
    warn "Dockerfile does not contain 'EXPOSE 80'." \
      "Make sure Coolify's 'Ports Exposes' matches your Dockerfile EXPOSE port."
  fi
fi

# Check local .env files for trailing-slash / secret mistakes
for ef in "$REPO_ROOT/.env" "$VIDEO_DIR/.env" "$VIDEO_DIR/.env.local"; do
  if [ -f "$ef" ]; then
    UPSTREAM="$(grep -E '^[[:space:]]*GATEWAY_UPSTREAM=' "$ef" | tail -n1 | cut -d'=' -f2- | tr -d "\"' \r")"
    if [ -n "$UPSTREAM" ] && [[ "$UPSTREAM" == */ ]]; then
      fail "GATEWAY_UPSTREAM in $(basename "$ef") ends with a trailing '/' ($UPSTREAM)." \
        "Remove the trailing slash so nginx /v1/* proxy routes don't return 404."
    fi
    if grep -qE '^[[:space:]]*VITE_.*(SECRET|PRIVATE|SERVICE_ROLE)[[:space:]]*=[[:space:]]*[^[:space:]]+' "$ef"; then
      warn "Possible private secret set in a VITE_* variable in $(basename "$ef")." \
        "VITE_* values are compiled into public browser JS. Never put private secrets there."
    fi
  fi
done

if command -v git >/dev/null 2>&1 && [ -d "$REPO_ROOT/.git" ]; then
  BRANCH="$(git -C "$REPO_ROOT" rev-parse --abbrev-ref HEAD 2>/dev/null || echo 'unknown')"
  ORIGIN="$(git -C "$REPO_ROOT" remote get-url origin 2>/dev/null || true)"
  if [ -n "$ORIGIN" ]; then
    pass "Git repo on branch '$BRANCH' -> $ORIGIN"
  else
    warn "No Git 'origin' remote found." \
      "Push this repo to GitHub/Gitea so Coolify can pull and build it."
  fi
  DIRTY="$(git -C "$REPO_ROOT" status --porcelain 2>/dev/null | wc -l | tr -d ' ')"
  if [ "${DIRTY:-0}" -gt 0 ]; then
    warn "You have $DIRTY uncommitted local change(s)." \
      "Coolify deploys from Git, not local uncommitted edits. Commit and push before clicking Deploy."
  else
    pass "Git working tree is clean."
  fi
fi

# ==============================================================================
# 4. BUILD REGISTRIES (DOCKER HUB & NPM)
# ==============================================================================
section "4. Build Registries (Docker Hub & npm)"

NPM_CODE="$(http_status "https://registry.npmjs.org/-/ping")"
if [[ "$NPM_CODE" =~ ^[234][0-9][0-9]$ ]]; then
  pass "npm registry is reachable."
elif [ "$NPM_CODE" != "NO_CLIENT" ]; then
  fail "Cannot reach registry.npmjs.org (HTTP $NPM_CODE)." \
    "Check server/WSL internet & DNS so 'npm ci' succeeds during Docker build."
fi

HUB_CODE="$(http_status "https://registry-1.docker.io/v2/")"
if [[ "$HUB_CODE" =~ ^[234][0-9][0-9]$ ]]; then
  pass "Docker Hub is reachable."
elif [ "$HUB_CODE" != "NO_CLIENT" ]; then
  fail "Cannot reach Docker Hub (HTTP $HUB_CODE)." \
    "Check firewall/DNS or Pi-hole/AdGuard blocks on registry-1.docker.io."
fi

# ==============================================================================
# 5. OPTIONAL: OLLAMA (LOCAL AI)
# ==============================================================================
section "5. Optional: Ollama (Private Local AI)"

OLLAMA_CODE="$(http_status "$OLLAMA_URL/api/tags")"
if [[ "$OLLAMA_CODE" =~ ^2[0-9][0-9]$ ]]; then
  pass "Ollama is running at $OLLAMA_URL!"
  if command -v curl >/dev/null 2>&1; then
    TAGS_JSON="$(curl -sS --max-time 4 "$OLLAMA_URL/api/tags" 2>/dev/null || true)"
    if echo "$TAGS_JSON" | grep -qiE 'vl|vision|llava|gemma3|minicpm|moondream|pixtral'; then
      pass "At least one vision-capable Ollama model is installed."
    else
      warn "Ollama is running, but no vision model was detected." \
        "Pull a vision model for PenguinCut: ollama pull qwen2.5vl:7b (or llama3.2-vision)."
    fi
  fi
  info "Remember: set OLLAMA_ORIGINS=* on Ollama so your browser can reach it from your Coolify URL."
else
  info "Ollama not detected at $OLLAMA_URL (optional — you can use BYOK keys, Coolify's 1-click Ollama template, or 'docker compose --profile ollama up -d')."
fi

# ==============================================================================
# SUMMARY & COOLIFY WEB UI CHEAT SHEET
# ==============================================================================
section "Summary"

echo -e "  ${C_GREEN}Passed  : $PASS_COUNT${C_RESET}"
echo -e "  ${C_YELLOW}Warnings: $WARN_COUNT${C_RESET}"
if [ "$FAIL_COUNT" -gt 0 ]; then
  echo -e "  ${C_RED}Failed  : $FAIL_COUNT${C_RESET}"
else
  echo -e "  ${C_GREEN}Failed  : $FAIL_COUNT${C_RESET}"
fi

if [ ${#HINTS[@]} -gt 0 ]; then
  echo ""
  echo -e "  ${C_BOLD}Action Items to Check:${C_RESET}"
  for h in "${HINTS[@]}"; do
    echo -e "   * ${C_YELLOW}$h${C_RESET}"
  done
fi

echo ""
echo -e "  ${C_CYAN}Quick Coolify Web UI Cheat Sheet (PenguinCut):${C_RESET}"
echo "   1. + New Resource -> Application -> Git Repository"
echo "   2. Build Pack         : Dockerfile  (or Docker Compose using /docker-compose.yml)"
echo "   3. Base Directory     : /PilotPenguin-Highlighters"
echo "   4. Dockerfile Location: /Dockerfile"
echo "   5. Ports Exposes      : 80"
echo "   6. Health Check Path  : /  (Port 80)"
echo "   7. Set Domain or LAN port -> Click Deploy!"
echo ""

if [ "$FAIL_COUNT" -gt 0 ]; then
  echo -e "  ${C_RED}Result: Fix the [FAIL] item(s) above, then re-run bash scripts/precheck.sh${C_RESET}"
  exit 1
else
  echo -e "  ${C_GREEN}Result: Ready to deploy PenguinCut!${C_RESET}"
  exit 0
fi
