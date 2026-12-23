param(
  [string]$PluginDir = (Join-Path $env:USERPROFILE ".gemini\config\plugins\better-katex"),
  [switch]$KeepData
)

$ErrorActionPreference = "Stop"

if (Test-Path $PluginDir) {
  Remove-Item -Recurse -Force $PluginDir
  Write-Host "[better-katex] Removed plugin directory: $PluginDir"
} else {
  Write-Host "[better-katex] Plugin directory not found: $PluginDir"
}

if (-not $KeepData) {
  $dataDir = Join-Path $env:USERPROFILE ".gemini\antigravity\plugin_data\better-katex"
  if (Test-Path $dataDir) {
    Remove-Item -Recurse -Force $dataDir
    Write-Host "[better-katex] Removed plugin data: $dataDir"
  }
}

Write-Host "[better-katex] Uninstalled. Restart Antigravity to complete cleanup."
