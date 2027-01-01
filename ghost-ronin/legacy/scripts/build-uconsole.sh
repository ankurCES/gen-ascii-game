#!/usr/bin/env bash
# Cross-compile for ClockworkPi uConsole / Raspberry Pi (aarch64 Linux).
# Requires one of: `cargo zigbuild` (cargo install cargo-zigbuild + zig),
# or `aarch64-linux-gnu-gcc` in PATH as linker.
set -euo pipefail
cd "$(dirname "$0")/.."
rustup target add aarch64-unknown-linux-gnu
if command -v cargo-zigbuild >/dev/null 2>&1; then
  CARGO_NET_OFFLINE=true cargo zigbuild --release --target aarch64-unknown-linux-gnu
else
  export CARGO_TARGET_AARCH64_UNKNOWN_LINUX_GNU_LINKER=aarch64-linux-gnu-gcc
  CARGO_NET_OFFLINE=true cargo build --release --target aarch64-unknown-linux-gnu
fi
echo "Binary: target/aarch64-unknown-linux-gnu/release/ghost-ronin"
echo "Copy to uConsole and run inside a truecolor terminal (>= 100x36):"
echo "  ./ghost-ronin                # keyboard + /dev/input/js0 gamepad (XYAB)"
echo "  GR_JOYSTICK=/dev/input/js1 ./ghost-ronin"
