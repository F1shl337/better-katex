#!/usr/bin/env sh
set -eu

REPO_ROOT="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
PLUGIN_DIR="${1:-$HOME/.gemini/config/plugins/better-katex}"

if [ ! -f "$REPO_ROOT/dist/app.html" ] || [ ! -f "$REPO_ROOT/dist/server.mjs" ]; then
  if ! command -v node >/dev/null 2>&1; then
    echo "[better-katex] Error: Node.js (>= 20) is required to build from source." >&2
    exit 1
  fi
  (
    cd "$REPO_ROOT"
    if [ ! -d "$REPO_ROOT/node_modules" ]; then
      echo "[better-katex] Installing build dependencies..."
      npm install --no-audit --no-fund
    fi
    echo "[better-katex] Building single-file UI and MCP server..."
    npm run build
  )
fi

echo "[better-katex] Installing plugin to: $PLUGIN_DIR"
mkdir -p "$PLUGIN_DIR/dist" "$PLUGIN_DIR/assets" "$PLUGIN_DIR/rules" "$PLUGIN_DIR/skills/better-katex"
rm -rf "$PLUGIN_DIR/sidecars" 2>/dev/null || true

cp "$REPO_ROOT/plugin.json" "$PLUGIN_DIR/plugin.json"
cp "$REPO_ROOT/mcp_config.json" "$PLUGIN_DIR/mcp_config.json"
[ -f "$REPO_ROOT/README.md" ] && cp "$REPO_ROOT/README.md" "$PLUGIN_DIR/README.md"
cp "$REPO_ROOT/assets/logo.svg" "$PLUGIN_DIR/assets/logo.svg"
cp "$REPO_ROOT/rules/AGENTS.md" "$PLUGIN_DIR/rules/AGENTS.md"
cp "$REPO_ROOT/skills/better-katex/SKILL.md" "$PLUGIN_DIR/skills/better-katex/SKILL.md"
cp "$REPO_ROOT/dist/server.mjs" "$PLUGIN_DIR/dist/server.mjs"
cp "$REPO_ROOT/dist/app.html" "$PLUGIN_DIR/dist/app.html"

echo "[better-katex] Installed successfully! Restart or refresh Antigravity to load Better KaTeX."
