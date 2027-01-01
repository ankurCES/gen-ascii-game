#!/usr/bin/env bash
# Serve the WebGL2 2K ASCII build on http://127.0.0.1:8765 and open it.
set -euo pipefail
cd "$(dirname "$0")/../web"
PORT="${GR_PORT:-8765}"
if ! curl -s -o /dev/null "http://127.0.0.1:$PORT/index.html"; then
  nohup python3 -m http.server "$PORT" --bind 127.0.0.1 >/tmp/ghost-ronin-web.log 2>&1 &
  sleep 0.5
fi
echo "Ghost Ronin (web) → http://127.0.0.1:$PORT/index.html"
echo "  Options: ?w=2560&h=1440 (default 2K) · ?w=1920&h=1080 · ?debug=1&level=0..4 (skip to a chapter)"
command -v open >/dev/null && open "http://127.0.0.1:$PORT/index.html"
