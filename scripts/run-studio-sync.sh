#!/bin/sh
# BVILDER LABS — Hardened Unattended Studio Sync Wrapper
# The ONLY executable command granted to the scheduled Hourly Agent Sync automation.
# - Rejects any argument other than --apply or --dry-run (no arbitrary scripts or flags).
# - Scrubs application/cloud secrets from the child environment.
# - Runs the reviewed repository synchronization runner via explicit absolute paths.

set -eu

NODE_BIN="/Users/mac/.gemini/antigravity/scratch/.tools/node/bin/node"
RUNNER="/Users/mac/.gemini/antigravity/scratch/bvilder-labs/scripts/studio-sync.mjs"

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

# Scrub potentially sensitive application/cloud/database secrets before spawning Node
unset DATABASE_URL OWNER_DATABASE_URL GITHUB_CLIENT_ID GITHUB_CLIENT_SECRET \
  STUDIO_SESSION_SECRET GITHUB_TOKEN GITHUB_CONTENT_TOKEN GH_TOKEN \
  CLOUDFLARE_API_TOKEN VERCEL_TOKEN NEON_API_KEY \
  AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN \
  OPENAI_API_KEY ANTHROPIC_API_KEY GEMINI_API_KEY GOOGLE_API_KEY \
  GROQ_API_KEY COINGECKO_API_KEY EVAL_ACCESS_TOKEN

exec "$NODE_BIN" "$RUNNER" "$MODE"
