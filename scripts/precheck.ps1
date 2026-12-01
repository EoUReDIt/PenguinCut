<#
.SYNOPSIS
    PenguinCut + Coolify Home-Lab Precheck Script (PowerShell)

.DESCRIPTION
    Beginner-friendly preflight checker for deploying PenguinCut (PilotPenguin-Highlighters)
    on a home lab with Coolify and Docker. Checks Docker, Coolify, reverse proxy,
    ports, disk/RAM, Git push status, Dockerfile/nginx config, internet access,
    and optional Ollama vision setup — with plain-English fix hints for every issue.

.EXAMPLE
    .\scripts\precheck.ps1
    Runs local checks (Coolify on this machine or WSL2).

.EXAMPLE
    .\scripts\precheck.ps1 -CoolifyUrl http://192.168.1.50:8000
    Checks your remote Coolify dashboard over LAN + local repo readiness.

.EXAMPLE
    .\scripts\precheck.ps1 -CoolifyUrl http://192.168.1.50:8000 -SshHost root@192.168.1.50
    Also inspects Docker, Coolify containers, disk space, and RAM on your remote Linux server via SSH.

.EXAMPLE
    .\scripts\precheck.ps1 -CoolifyUrl http://192.168.1.50:8000 -OllamaUrl http://192.168.1.50:11434
    Also checks your home-lab Ollama server and installed vision models.
#>

[CmdletBinding()]
param(
    [string]$CoolifyUrl = $(if ($env:COOLIFY_URL) { $env:COOLIFY_URL } else { "http://localhost:8000" }),
    [string]$OllamaUrl  = $(if ($env:OLLAMA_URL)  { $env:OLLAMA_URL }  else { "http://localhost:11434" }),
    [string]$SshHost    = $env:COOLIFY_SSH_HOST,
    [switch]$NonInteractive
)

$ErrorActionPreference = "Continue"

# --- Counters & Helpers ---
$script:PassCount = 0
$script:WarnCount = 0
$script:FailCount = 0
$script:FixHints  = New-Object System.Collections.Generic.List[string]

function Write-Section {
    param([string]$Title)
    Write-Host ""
    Write-Host "============================================================" -ForegroundColor DarkCyan
    Write-Host "  $Title" -ForegroundColor Cyan
    Write-Host "============================================================" -ForegroundColor DarkCyan
}

function Write-Pass {
    param([string]$Message)
    $script:PassCount++
    Write-Host "  [PASS] " -ForegroundColor Green -NoNewline
    Write-Host $Message
}

function Write-Warn {
    param([string]$Message, [string]$Hint = "")
    $script:WarnCount++
    Write-Host "  [WARN] " -ForegroundColor Yellow -NoNewline
    Write-Host $Message
    if ($Hint) {
        Write-Host "         Hint: $Hint" -ForegroundColor DarkYellow
        $script:FixHints.Add("[WARN] $Message -> $Hint")
    }
}

function Write-Fail {
    param([string]$Message, [string]$Hint = "")
    $script:FailCount++
    Write-Host "  [FAIL] " -ForegroundColor Red -NoNewline
    Write-Host $Message
    if ($Hint) {
        Write-Host "         Fix : $Hint" -ForegroundColor Magenta
        $script:FixHints.Add("[FAIL] $Message -> $Hint")
    }
}

function Write-Info {
    param([string]$Message)
    Write-Host "  [INFO] " -ForegroundColor Gray -NoNewline
    Write-Host $Message -ForegroundColor Gray
}

function Invoke-HostCmd {
    param([string]$Command)
    if ($SshHost) {
        $output = & ssh -o BatchMode=yes -o ConnectTimeout=6 $SshHost $Command 2>&1
        return @{
            ExitCode = $LASTEXITCODE
            Output   = ($output -join "`n").Trim()
        }
    }
    else {
        $output = Invoke-Expression "$Command 2>&1"
        return @{
            ExitCode = $LASTEXITCODE
            Output   = ($output -join "`n").Trim()
        }
    }
}

function Test-HttpEndpoint {
    param(
        [string]$Url,
        [int]$TimeoutSec = 5
    )
    try {
        $params = @{
            Uri         = $Url
            TimeoutSec  = $TimeoutSec
            ErrorAction = "Stop"
        }
        # Avoid IE engine dependency on Windows PowerShell 5.1
        if ($PSVersionTable.PSVersion.Major -lt 6) {
            $params["UseBasicParsing"] = $true
        }
        $resp = Invoke-WebRequest @params
        return @{ Ok = $true; StatusCode = [int]$resp.StatusCode; Content = $resp.Content; Error = "" }
    }
    catch {
        $status = 0
        if ($_.Exception.Response -and $_.Exception.Response.StatusCode) {
            $status = [int]$_.Exception.Response.StatusCode
        }
        # Any HTTP response (even 302 login redirect or 401) means the server is up and listening
        if ($status -ge 200 -and $status -lt 500) {
            return @{ Ok = $true; StatusCode = $status; Content = ""; Error = "" }
        }
        return @{ Ok = $false; StatusCode = $status; Content = ""; Error = $_.Exception.Message }
    }
}

function Get-RepoRoot {
    $here = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
    $candidate = Resolve-Path (Join-Path $here "..") -ErrorAction SilentlyContinue
    if ($candidate -and (Test-Path (Join-Path $candidate "PilotPenguin-Highlighters\Dockerfile"))) {
        return $candidate.Path
    }
    if (Test-Path (Join-Path (Get-Location).Path "PilotPenguin-Highlighters\Dockerfile")) {
        return (Get-Location).Path
    }
    return (Get-Location).Path
}

# --- Banner ---
Write-Host ""
Write-Host "  PenguinCut Home-Lab Precheck (Coolify + Docker)" -ForegroundColor White
Write-Host "  ------------------------------------------------" -ForegroundColor DarkGray

# Optional quick prompt if user ran script with default localhost and wants to point to a LAN server
if (-not $NonInteractive -and $CoolifyUrl -eq "http://localhost:8000" -and -not $SshHost) {
    Write-Host "  Press ENTER to check localhost, or type your Coolify URL (e.g. http://192.168.1.50:8000):" -ForegroundColor Gray
    $userInput = Read-Host "  Coolify URL [http://localhost:8000]"
    if ($userInput -and $userInput.Trim() -ne "") {
        $CoolifyUrl = $userInput.Trim().TrimEnd("/")
    }
}

$CoolifyUrl = $CoolifyUrl.TrimEnd("/")
$OllamaUrl  = $OllamaUrl.TrimEnd("/")
$RepoRoot   = Get-RepoRoot
$TargetLabel = if ($SshHost) { "Remote server ($SshHost)" } else { "Local machine" }

Write-Info "Repo root  : $RepoRoot"
Write-Info "Docker host: $TargetLabel"
Write-Info "Coolify URL: $CoolifyUrl"
Write-Info "Ollama URL : $OllamaUrl"

# ==============================================================================
# 1. REMOTE SSH REACHABILITY (ONLY IF -SshHost PROVIDED)
# ==============================================================================
$canInspectDockerHost = $true
if ($SshHost) {
    Write-Section "1. Remote Home-Lab SSH Connection"
    $sshCmd = Get-Command ssh -ErrorAction SilentlyContinue
    if (-not $sshCmd) {
        Write-Fail "OpenSSH client ('ssh') is not installed on this Windows PC." `
            "Install Windows OpenSSH Client (Settings -> System -> Optional features -> OpenSSH Client), or run scripts/precheck.sh directly on your Coolify server."
        $canInspectDockerHost = $false
    }
    else {
        $probe = Invoke-HostCmd "echo ok"
        if ($probe.ExitCode -eq 0 -and $probe.Output -match "ok") {
            Write-Pass "Connected to $SshHost via SSH."
        }
        else {
            Write-Fail "Could not connect to $SshHost via passwordless SSH." `
                "Make sure SSH works ('ssh $SshHost'), or copy scripts/precheck.sh to your server and run 'bash precheck.sh' there."
            $canInspectDockerHost = $false
        }
    }
}

# ==============================================================================
# 2. DOCKER ENGINE & RESOURCES
# ==============================================================================
Write-Section "2. Docker Engine, Compose & Server Resources ($TargetLabel)"

$isRemoteCoolifyWithoutSsh = (-not $SshHost) -and ($CoolifyUrl -notmatch "^https?://(localhost|127\.0\.0\.1)(:|/|$)")

if ($isRemoteCoolifyWithoutSsh) {
    Write-Info "Coolify URL points to another machine, and -SshHost was not provided."
    Write-Info "Checking local Docker (optional for Coolify remote deploys). Pass -SshHost user@server-ip to inspect your Coolify server's Docker."
}

$dockerRunning = $false
if ($canInspectDockerHost) {
    if ($SshHost) {
        $dkVer = Invoke-HostCmd "docker --version"
        if ($dkVer.ExitCode -eq 0) {
            Write-Pass "Docker installed on server: $($dkVer.Output)"
        }
        else {
            Write-Fail "Docker is not installed on $SshHost." `
                "Install Docker + Coolify on the Linux server: curl -fsSL https://cdn.coollabs.io/coolify/install.sh | sudo bash"
        }

        $dkInfo = Invoke-HostCmd "docker info --format '{{.ServerVersion}}'"
        if ($dkInfo.ExitCode -eq 0 -and $dkInfo.Output) {
            Write-Pass "Docker daemon is running (Engine $($dkInfo.Output))."
            $dockerRunning = $true
        }
        else {
            $errHint = "Run 'sudo systemctl enable --now docker' on the server."
            if ($dkInfo.Output -match "permission denied") {
                $errHint = "Your SSH user lacks Docker permissions. Run 'sudo usermod -aG docker `$USER' then log out and back in (or connect as root)."
            }
            Write-Fail "Docker daemon is not responding on $SshHost." $errHint
        }

        $dkCompose = Invoke-HostCmd "docker compose version"
        if ($dkCompose.ExitCode -eq 0) {
            Write-Pass "Docker Compose available: $($dkCompose.Output)"
        }
        else {
            Write-Fail "Docker Compose v2 plugin is missing on $SshHost." `
                "Install it with: sudo apt-get update && sudo apt-get install -y docker-compose-plugin"
        }

        # Disk & RAM on Linux host
        $diskKb = Invoke-HostCmd "df -Pk / | awk 'NR==2 {print `$4}'"
        if ($diskKb.ExitCode -eq 0 -and $diskKb.Output -match "^\d+$") {
            $freeGb = [math]::Round(([double]$diskKb.Output) / 1MB, 1)
            if ($freeGb -ge 5) {
                Write-Pass "Server free disk space: ${freeGb} GB (5+ GB recommended)."
            }
            else {
                Write-Fail "Low disk space on server: ${freeGb} GB free (need at least 5 GB for Docker image builds)." `
                    "Free space by pruning unused Docker images: 'docker system prune -af' (careful: removes unused images)."
            }
        }

        $ramMb = Invoke-HostCmd "free -m | awk '/^Mem:/ {print `$2}'"
        if ($ramMb.ExitCode -eq 0 -and $ramMb.Output -match "^\d+$") {
            $totalGb = [math]::Round(([double]$ramMb.Output) / 1024, 1)
            if ([int]$ramMb.Output -ge 2048) {
                Write-Pass "Server RAM: ${totalGb} GB (2+ GB recommended for Vite builds)."
            }
            else {
                Write-Warn "Server RAM is ${totalGb} GB (Vite + TypeScript builds can spike near 1.5-2 GB)." `
                    "Add a 2 GB swap file on the server if Coolify builds ever fail with 'JavaScript heap out of memory'."
            }
        }
    }
    else {
        $dkCmd = Get-Command docker -ErrorAction SilentlyContinue
        if ($dkCmd) {
            $ver = (& docker --version 2>&1) -join ""
            Write-Pass "Local Docker CLI found: $ver"

            $infoOut = (& docker info --format "{{.ServerVersion}}" 2>&1) -join "`n"
            if ($LASTEXITCODE -eq 0 -and $infoOut.Trim()) {
                Write-Pass "Local Docker daemon is running (Engine $($infoOut.Trim()))."
                $dockerRunning = $true
            }
            else {
                if ($isRemoteCoolifyWithoutSsh) {
                    Write-Info "Local Docker Desktop is not running (that's okay since your Coolify server is remote)."
                }
                else {
                    Write-Fail "Docker Desktop / Docker daemon is NOT running." `
                        "Open Docker Desktop from the Start Menu and wait until the bottom-left whale icon turns green, then re-run this script."
                }
            }

            $compOut = (& docker compose version 2>&1) -join ""
            if ($LASTEXITCODE -eq 0) {
                Write-Pass "Docker Compose v2 found: $compOut"
            }
            elseif (-not $isRemoteCoolifyWithoutSsh) {
                Write-Warn "Docker Compose v2 not found locally." `
                    "Update Docker Desktop so 'docker compose' is enabled."
            }
        }
        else {
            if ($isRemoteCoolifyWithoutSsh) {
                Write-Info "Docker is not installed on this Windows PC (not required when deploying on a remote Coolify server)."
            }
            else {
                Write-Fail "Docker is not installed on this PC." `
                    "If Coolify is on a separate home-lab server, re-run with: .\scripts\precheck.ps1 -CoolifyUrl http://YOUR-SERVER-IP:8000"
            }
        }

        # Local Windows disk check (drive containing repo)
        try {
            $driveLetter = (Split-Path -Qualifier $RepoRoot).TrimEnd(":")
            $drive = Get-PSDrive -Name $driveLetter -ErrorAction Stop
            $freeGb = [math]::Round($drive.Free / 1GB, 1)
            if ($freeGb -ge 5) {
                Write-Pass "Local drive ${driveLetter}: has ${freeGb} GB free."
            }
            else {
                Write-Warn "Local drive ${driveLetter}: only has ${freeGb} GB free." `
                    "Free up at least 5 GB if you plan to build Docker images locally."
            }
        }
        catch {
            Write-Info "Skipped local drive space check."
        }
    }
}

# ==============================================================================
# 3. COOLIFY INSTALLATION, CONTAINERS & WEB UI
# ==============================================================================
Write-Section "3. Coolify Health & Reverse Proxy"

# 3a. HTTP reachability of Coolify Web UI
$coolifyProbe = Test-HttpEndpoint -Url $CoolifyUrl -TimeoutSec 6
if ($coolifyProbe.Ok) {
    Write-Pass "Coolify Web UI is reachable at $CoolifyUrl (HTTP $($coolifyProbe.StatusCode))."
}
else {
    Write-Fail "Cannot reach Coolify Web UI at $CoolifyUrl." `
        "1) Confirm your Coolify server is powered on and port 8000 is open in its firewall (e.g. 'sudo ufw allow 8000/tcp'). 2) Verify the IP/URL and re-run: .\scripts\precheck.ps1 -CoolifyUrl http://YOUR-SERVER-IP:8000"
}

# 3b. Inspect Coolify containers if Docker is reachable
if ($dockerRunning) {
    $psCmd = "docker ps --format '{{.Names}}|{{.Status}}'"
    $psRes = Invoke-HostCmd $psCmd
    $lines = @()
    if ($psRes.ExitCode -eq 0 -and $psRes.Output) {
        $lines = $psRes.Output -split "`r?`n"
    }

    $coolifyCore  = $lines | Where-Object { $_ -match "^coolify\|" }
    $coolifyProxy = $lines | Where-Object { $_ -match "^coolify-proxy\|" }
    $coolifyDb    = $lines | Where-Object { $_ -match "^coolify-db\|" }
    $coolifyRedis = $lines | Where-Object { $_ -match "^coolify-redis\|" }

    if ($coolifyCore) {
        Write-Pass "Coolify core container is running ($($coolifyCore -replace '^coolify\|',''))."
    }
    elseif (-not $isRemoteCoolifyWithoutSsh) {
        Write-Fail "No 'coolify' Docker container found on $TargetLabel." `
            "If Coolify lives on another home-lab machine, re-run with -CoolifyUrl http://SERVER-IP:8000 -SshHost user@SERVER-IP. Otherwise start Coolify: cd /data/coolify/source && docker compose up -d"
    }

    if ($coolifyProxy) {
        Write-Pass "Coolify reverse proxy ('coolify-proxy') is running."
    }
    elseif ($coolifyCore) {
        Write-Fail "Coolify reverse proxy ('coolify-proxy') is NOT running!" `
            "Open Coolify Web UI -> Servers -> localhost -> Proxy -> click 'Start Proxy' (or 'Restart Proxy'). Without it, domains and port 80/443 routing won't work."
    }

    if ($coolifyDb -and $coolifyRedis) {
        Write-Pass "Coolify database ('coolify-db') and queue ('coolify-redis') are running."
    }
    elseif ($coolifyCore) {
        Write-Warn "One of Coolify's support containers (coolify-db / coolify-redis) is not running." `
            "In the Coolify server terminal run: curl -fsSL https://cdn.coollabs.io/coolify/install.sh | sudo bash (safe upgrade/repair)."
    }

    # Check if host ports 80 / 443 are listening on remote Linux server
    if ($SshHost) {
        $portsRes = Invoke-HostCmd "ss -tln 2>/dev/null || netstat -tln 2>/dev/null"
        if ($portsRes.Output -match ":80\s") {
            Write-Pass "Port 80 (HTTP) is listening on the Coolify server."
        }
        else {
            Write-Warn "Port 80 does not appear to be listening on $SshHost." `
                "Start the Coolify Proxy in Coolify UI -> Servers -> Proxy -> Start Proxy."
        }
        if ($portsRes.Output -match ":443\s") {
            Write-Pass "Port 443 (HTTPS) is listening on the Coolify server."
        }
        else {
            Write-Info "Port 443 is not listening (fine for local HTTP LAN access; enable Proxy + HTTPS domain if you want SSL)."
        }
    }
}

# ==============================================================================
# 4. PENGUINCUT REPO, DOCKERFILE & GIT READINESS
# ==============================================================================
Write-Section "4. PenguinCut Build Files & Git Push Readiness"

$videoDir       = Join-Path $RepoRoot "PilotPenguin-Highlighters"
$dockerfilePath = Join-Path $videoDir "Dockerfile"
$pkgJsonPath    = Join-Path $videoDir "package.json"
$pkgLockPath    = Join-Path $videoDir "package-lock.json"
$nginxTplPath   = Join-Path $videoDir "nginx\default.conf.template"

$requiredFiles = @(
    @{ Path = $dockerfilePath; Label = "PilotPenguin-Highlighters/Dockerfile" },
    @{ Path = $pkgJsonPath;    Label = "PilotPenguin-Highlighters/package.json" },
    @{ Path = $pkgLockPath;    Label = "PilotPenguin-Highlighters/package-lock.json (needed by 'npm ci')" },
    @{ Path = $nginxTplPath;   Label = "PilotPenguin-Highlighters/nginx/default.conf.template" }
)

foreach ($item in $requiredFiles) {
    if (Test-Path $item.Path) {
        Write-Pass "Found $($item.Label)."
    }
    else {
        Write-Fail "Missing $($item.Label)!" `
            "Make sure you are running this script inside the PenguinCut repository root."
    }
}

$composePath = Join-Path $RepoRoot "docker-compose.yml"
if (Test-Path $composePath) {
    Write-Pass "Found root docker-compose.yml."
    if ($dockerRunning -and -not $SshHost) {
        $null = & docker compose -f $composePath config --quiet 2>&1
        if ($LASTEXITCODE -eq 0) {
            Write-Pass "docker-compose.yml validated cleanly with 'docker compose config'."
        }
        else {
            Write-Fail "docker-compose.yml failed 'docker compose config' validation." `
                "Run 'docker compose config' to see which line has a syntax error."
        }
    }
}
else {
    Write-Warn "No root docker-compose.yml found." `
        "Coolify can still deploy using Build Pack: Dockerfile with Base Directory: /PilotPenguin-Highlighters."
}

if (Test-Path $dockerfilePath) {
    $dfText = Get-Content $dockerfilePath -Raw
    if ($dfText -match "EXPOSE\s+80") {
        Write-Pass "Dockerfile exposes port 80 (matches Coolify 'Ports Exposes: 80')."
    }
    else {
        Write-Warn "Dockerfile does not contain 'EXPOSE 80'." `
            "Check which port Dockerfile exposes and enter that exact number in Coolify -> Ports Exposes."
    }
}

# Check local .env files for common mistakes
$envFiles = @(
    (Join-Path $videoDir ".env"),
    (Join-Path $videoDir ".env.local")
)
foreach ($ef in $envFiles) {
    if (Test-Path $ef) {
        $envLines = Get-Content $ef
        foreach ($line in $envLines) {
            if ($line -match "^\s*GATEWAY_UPSTREAM\s*=\s*(.+)$") {
                $val = $Matches[1].Trim().Trim('"').Trim("'")
                if ($val.EndsWith("/")) {
                    Write-Fail "GATEWAY_UPSTREAM in $(Split-Path -Leaf $ef) ends with a trailing '/' ($val)." `
                        "Remove the trailing slash! A trailing slash causes nginx /v1/* proxy routes to return 404."
                }
            }
            if ($line -match "^\s*VITE_.*(SECRET|PRIVATE|SERVICE_ROLE)\s*=\s*\S+") {
                Write-Warn "Possible secret found in a VITE_* variable in $(Split-Path -Leaf $ef)." `
                    "Anything starting with VITE_ is baked into public browser JS. Never put private secrets in VITE_* variables."
            }
        }
    }
}

# Check Git status (so Coolify actually pulls your latest commits!)
$gitCmd = Get-Command git -ErrorAction SilentlyContinue
if ($gitCmd -and (Test-Path (Join-Path $RepoRoot ".git"))) {
    Push-Location $RepoRoot
    try {
        $branch = (& git rev-parse --abbrev-ref HEAD 2>&1) -join ""
        $origin = (& git remote get-url origin 2>&1) -join ""
        if ($LASTEXITCODE -eq 0 -and $origin) {
            Write-Pass "Git repo on branch '$branch' -> $origin"
        }
        else {
            Write-Warn "No Git 'origin' remote configured." `
                "Coolify deploys by pulling from GitHub/Git. Push this repo to GitHub and connect it in Coolify -> Sources."
        }

        $dirty = & git status --porcelain 2>&1
        if ($dirty) {
            $dirtyCount = ($dirty | Measure-Object).Count
            Write-Warn "You have $dirtyCount uncommitted local change(s)." `
                "Coolify builds what is pushed to Git, NOT unsaved local files. Commit and push before clicking Deploy in Coolify."
        }
        else {
            Write-Pass "Git working tree is clean (ready to deploy from branch '$branch')."
        }
    }
    finally {
        Pop-Location
    }
}
else {
    Write-Info "Git check skipped (no .git folder or git CLI not installed)."
}

# ==============================================================================
# 5. INTERNET & DOCKER/NPM REGISTRY ACCESS (NEEDED FOR BUILDS)
# ==============================================================================
Write-Section "5. Build Registries (Docker Hub & npm)"

$npmProbe = Test-HttpEndpoint -Url "https://registry.npmjs.org/-/ping" -TimeoutSec 5
if ($npmProbe.Ok) {
    Write-Pass "npm registry is reachable (needed for 'npm ci' inside Docker build)."
}
else {
    Write-Fail "Cannot reach registry.npmjs.org." `
        "Check your home-lab internet/DNS settings. The Dockerfile needs npm access during the first build."
}

$hubProbe = Test-HttpEndpoint -Url "https://registry-1.docker.io/v2/" -TimeoutSec 5
if ($hubProbe.Ok) {
    Write-Pass "Docker Hub is reachable (needed to pull node:22-alpine and nginx:1.29-alpine)."
}
else {
    Write-Fail "Cannot reach Docker Hub (registry-1.docker.io)." `
        "Check firewall/DNS or Pi-hole/AdGuard blocks on registry-1.docker.io."
}

# ==============================================================================
# 6. OPTIONAL: LOCAL OLLAMA CHECK (FOR PRIVATE HOME-LAB AI)
# ==============================================================================
Write-Section "6. Optional: Ollama (Private Local AI)"

$ollamaProbe = Test-HttpEndpoint -Url "$OllamaUrl/api/tags" -TimeoutSec 4
if ($ollamaProbe.Ok) {
    Write-Pass "Ollama is running at $OllamaUrl!"
    try {
        $json = $ollamaProbe.Content | ConvertFrom-Json
        $models = @($json.models | ForEach-Object { $_.name })
        if ($models.Count -gt 0) {
            $visionModels = @($models | Where-Object { $_ -match "vl|vision|llava|gemma3|minicpm|moondream|pixtral|qwen2\.5vl|qwen3-vl" })
            if ($visionModels.Count -gt 0) {
                Write-Pass "Vision model(s) ready for PenguinCut: $($visionModels -join ', ')"
            }
            else {
                Write-Warn "Ollama is running, but no vision model was detected (found: $($models -join ', '))." `
                    "PenguinCut analyzes video frames, so pull a vision model: 'ollama pull qwen2.5vl:7b' (or 'llama3.2-vision')."
            }
        }
        else {
            Write-Warn "Ollama is running, but has 0 models downloaded." `
                "Pull a vision model: 'ollama pull qwen2.5vl:7b' (or 'gemma3:4b')."
        }
    }
    catch {
        Write-Info "Ollama responded, but could not parse model list."
    }
    Write-Info "Remember: set OLLAMA_ORIGINS=* on Ollama so your browser can talk to it from your Coolify URL."
}
else {
    Write-Info "Ollama not detected at $OllamaUrl (totally optional — you can still use BYOK API keys or add Coolify's 1-click Ollama template later)."
}

# ==============================================================================
# SUMMARY & COOLIFY UI CHEAT SHEET
# ==============================================================================
Write-Section "Summary"

Write-Host "  Passed  : $script:PassCount" -ForegroundColor Green
Write-Host "  Warnings: $script:WarnCount" -ForegroundColor Yellow
Write-Host "  Failed  : $script:FailCount" -ForegroundColor $(if ($script:FailCount -gt 0) { "Red" } else { "Green" })

if ($script:FixHints.Count -gt 0) {
    Write-Host ""
    Write-Host "  Action Items to Check:" -ForegroundColor White
    foreach ($h in $script:FixHints) {
        Write-Host "   * $h" -ForegroundColor Yellow
    }
}

Write-Host ""
Write-Host "  Quick Coolify Web UI Cheat Sheet (PenguinCut):" -ForegroundColor Cyan
Write-Host "   1. + New Resource -> Application -> Git Repository" -ForegroundColor White
Write-Host "   2. Build Pack         : Dockerfile" -ForegroundColor White
Write-Host "   3. Base Directory     : /PilotPenguin-Highlighters" -ForegroundColor White
Write-Host "   4. Dockerfile Location: /Dockerfile" -ForegroundColor White
Write-Host "   5. Ports Exposes      : 80" -ForegroundColor White
Write-Host "   6. Health Check Path  : /  (Port 80)" -ForegroundColor White
Write-Host "   7. Set Domain or LAN port -> Click Deploy!" -ForegroundColor White
Write-Host ""

if ($script:FailCount -gt 0) {
    Write-Host "  Result: Fix the [FAIL] item(s) above, then re-run .\scripts\precheck.ps1" -ForegroundColor Red
    exit 1
}
else {
    Write-Host "  Result: Ready to deploy PenguinCut in Coolify!" -ForegroundColor Green
    exit 0
}
