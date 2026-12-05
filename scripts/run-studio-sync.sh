#!/bin/sh
# BVILDER LABS — Pinned Hardened Unattended Studio Sync Wrapper
# The ONLY executable command granted to the scheduled Hourly Agent Sync automation.
# - Rejects any argument other than --apply or --dry-run (no arbitrary scripts or flags).
# - Verifies SHA-256 manifest (SHA256SUMS) when running from a pinned runtime directory.
# - Runs with `env -i` strict minimal allowlisted environment (zero inherited secrets).
# - Executes the sibling reviewed runner (studio-sync.mjs) via explicit absolute paths.

set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
NODE_BIN="/Users/mac/.gemini/antigravity/scratch/.tools/node/bin/node"
RUNNER="$SCRIPT_DIR/studio-sync.mjs"
CHECKSUM_FILE="$SCRIPT_DIR/SHA256SUMS"

MODE="--dry-run"
if [ "$#" -gt 1 ]; then
  echo '{"status":"rejected","reason":"too_many_arguments"}' >&2
  exit 64
elif [ "$#" -eq 1 ]; then
  case "$1" in
    --apply|--dry-run)
      MODE="$1"
      ;;
    *)
      echo '{"status":"rejected","reason":"unauthorized_argument"}' >&2
      exit 64
      ;;
  esac
fi

if [ ! -x "$NODE_BIN" ] || [ ! -r "$RUNNER" ]; then
  echo '{"status":"error","reason":"runner_or_node_missing"}' >&2
  exit 66
fi

# Verify cryptographic integrity whenever a pinned SHA256SUMS manifest is present
if [ -f "$CHECKSUM_FILE" ]; then
  if ! (cd "$SCRIPT_DIR" && /usr/bin/shasum -a 256 -c "$CHECKSUM_FILE" >/dev/null 2>&1); then
    echo '{"status":"rejected","reason":"integrity_check_failed"}' >&2
    exit 78
  fi
fi

PAUSE_OVERRIDE="${STUDIO_SYNC_PAUSED:-}"

# Minimal allowlisted environment via `env -i`: strips all inherited secrets/tokens
exec /usr/bin/env -i \
  PATH="/Users/mac/.gemini/antigravity/scratch/.tools/node/bin:/usr/bin:/bin" \
  HOME="/Users/mac" \
  USER="mac" \
  LANG="en_US.UTF-8" \
  LC_ALL="en_US.UTF-8" \
  TERM="dumb" \
  TMPDIR="/tmp" \
  GIT_TERMINAL_PROMPT="0" \
  STUDIO_SYNC_PAUSED="$PAUSE_OVERRIDE" \
  "$NODE_BIN" "$RUNNER" "$MODE"
