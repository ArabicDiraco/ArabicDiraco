#!/usr/bin/env bash
# Stops everything start.sh started (by the pids it wrote).
here="$(cd "$(dirname "$0")" && pwd)"; DEVNET_DIR="${DEVNET_DIR:-$here/.devnet}"
for f in "$DEVNET_DIR"/*.pid; do [ -f "$f" ] && kill "$(cat "$f")" 2>/dev/null; rm -f "$f"; done; echo stopped
