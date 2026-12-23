param(
  [string]$PluginDir = (Join-Path $env:USERPROFILE ".gemini\config\plugins\better-katex"),
  [switch]$ForceRebuild
)

$ErrorActionPreference = "Stop"
$RepoRoot = $PSScriptRoot

$distHtml = Join-Path $RepoRoot "dist\app.html"
$distSrv  = Join-Path $RepoRoot "dist\server.mjs"

if ($ForceRebuild -or -not (Test-Path $distHtml) -or -not (Test-Path $distSrv)) {
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "Node.js (>= 20) is required to build Better KaTeX from source. Please install Node.js or download a prebuilt ZIP from GitHub Releases."
  }
  Push-Location $RepoRoot
  try {
    if (-not (Test-Path (Join-Path $RepoRoot "node_modules"))) {
      Write-Host "[better-katex] Installing build dependencies..."
      npm install --no-audit --no-fund
      if ($LASTEXITCODE -ne 0) { throw "npm install failed with exit code $LASTEXITCODE" }
    }
    Write-Host "[better-katex] Building single-file UI and MCP server..."
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "npm run build failed with exit code $LASTEXITCODE" }
  } finally {
    Pop-Location
  }
}

Write-Host "[better-katex] Installing plugin to: $PluginDir"
New-Item -ItemType Directory -Force -Path $PluginDir | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $PluginDir "dist") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $PluginDir "assets") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $PluginDir "rules") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $PluginDir "skills\better-katex") | Out-Null

$oldSidecars = Join-Path $PluginDir "sidecars"
if (Test-Path $oldSidecars) {
  Get-ChildItem -Path $oldSidecars -Recurse -File -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue
  Remove-Item -Recurse -Force $oldSidecars -ErrorAction SilentlyContinue
}

Copy-Item -Force (Join-Path $RepoRoot "plugin.json") (Join-Path $PluginDir "plugin.json")
Copy-Item -Force (Join-Path $RepoRoot "mcp_config.json") (Join-Path $PluginDir "mcp_config.json")
Copy-Item -Force (Join-Path $RepoRoot "README.md") (Join-Path $PluginDir "README.md") -ErrorAction SilentlyContinue
Copy-Item -Force (Join-Path $RepoRoot "assets\logo.svg") (Join-Path $PluginDir "assets\logo.svg")
Copy-Item -Force (Join-Path $RepoRoot "rules\AGENTS.md") (Join-Path $PluginDir "rules\AGENTS.md")
Copy-Item -Force (Join-Path $RepoRoot "skills\better-katex\SKILL.md") (Join-Path $PluginDir "skills\better-katex\SKILL.md")
Copy-Item -Force $distSrv (Join-Path $PluginDir "dist\server.mjs")
Copy-Item -Force $distHtml (Join-Path $PluginDir "dist\app.html")

Write-Host "[better-katex] Installed successfully! Restart or refresh Antigravity to see Better KaTeX in the left sidebar."
