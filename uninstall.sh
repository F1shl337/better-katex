#!/usr/bin/env sh
set -eu

PLUGIN_DIR="$HOME/.gemini/config/plugins/better-katex"
DATA_DIR="$HOME/.gemini/antigravity/plugin_data/better-katex"
KEEP_DATA=0

for arg in "$@"; do
  if [ "$arg" = "--keep-data" ]; then
    KEEP_DATA=1
  fi
done

if [ -d "$PLUGIN_DIR" ]; then
  rm -rf "$PLUGIN_DIR"
  echo "[better-katex] Removed plugin directory: $PLUGIN_DIR"
else
  echo "[better-katex] Plugin directory not found: $PLUGIN_DIR"
fi

if [ "$KEEP_DATA" -eq 0 ] && [ -d "$DATA_DIR" ]; then
  rm -rf "$DATA_DIR"
  echo "[better-katex] Removed plugin data: $DATA_DIR"
fi

echo "[better-katex] Uninstalled. Restart Antigravity to complete cleanup."
