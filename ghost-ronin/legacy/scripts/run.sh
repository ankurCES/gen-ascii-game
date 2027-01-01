#!/usr/bin/env bash
# Build and launch Ghost Ronin. Usage: scripts/run.sh [extra env...]
set -euo pipefail
cd "$(dirname "$0")/.."
CARGO_NET_OFFLINE=true cargo build --release -q
exec ./target/release/ghost-ronin "$@"
