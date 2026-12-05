#!/bin/sh
# BVILDER LABS — Reproducible Pinned Sync Runtime Installer
# Installs the reviewed sync wrapper and unified policy modules into an isolated
# read-only runtime directory outside mutable development worktrees and generates
# a verified SHA256SUMS manifest.

set -eu

SOURCE_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
PINNED_DIR="${1:-/Users/mac/.gemini/antigravity/studio-sync/pinned}"

mkdir -p "$PINNED_DIR"
chmod 755 "$PINNED_DIR"

# Remove read-only bits on prior pinned copies before atomic replacement
for f in run-studio-sync.sh studio-sync.mjs studio-sync-policy.mjs SHA256SUMS; do
  if [ -e "$PINNED_DIR/$f" ]; then
    chmod 644 "$PINNED_DIR/$f"
    rm -f "$PINNED_DIR/$f"
  fi
done

cp "$SOURCE_DIR/run-studio-sync.sh" "$PINNED_DIR/run-studio-sync.sh"
cp "$SOURCE_DIR/studio-sync.mjs" "$PINNED_DIR/studio-sync.mjs"
cp "$SOURCE_DIR/studio-sync-policy.mjs" "$PINNED_DIR/studio-sync-policy.mjs"

(
  cd "$PINNED_DIR"
  /usr/bin/shasum -a 256 run-studio-sync.sh studio-sync.mjs studio-sync-policy.mjs > SHA256SUMS
  /usr/bin/shasum -a 256 -c SHA256SUMS
)

chmod 555 "$PINNED_DIR/run-studio-sync.sh"
chmod 444 "$PINNED_DIR/studio-sync.mjs" "$PINNED_DIR/studio-sync-policy.mjs" "$PINNED_DIR/SHA256SUMS"

echo "Pinned sync runtime installed and verified at: $PINNED_DIR"
