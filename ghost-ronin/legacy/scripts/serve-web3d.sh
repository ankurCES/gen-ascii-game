#!/usr/bin/env bash
# Serve the three.js 3D-ASCII build (repo root on :8767) and open it.
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${GR_PORT3D:-8767}"
if ! curl -s -o /dev/null "http://127.0.0.1:$PORT/web3d/index.html"; then
  nohup python3 -m http.server "$PORT" --bind 127.0.0.1 >/tmp/ghost-ronin-web3d.log 2>&1 &
  sleep 0.5
fi
echo "Ghost Ronin 3D ASCII → http://127.0.0.1:$PORT/web3d/index.html"
echo "  ?w=2560&h=1440 (default 2K) · ?debug=1&level=0..4 (skip title)"
command -v open >/dev/null && open "http://127.0.0.1:$PORT/web3d/index.html"
