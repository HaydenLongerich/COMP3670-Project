#!/usr/bin/env bash
# Runs ON delta.cs.uwindsor.ca. Started by `npm run delta` from a laptop (scripts/delta-launch.mjs).
#
# 1. Makes sure Node 22.13+ is installed in ~/.local/node (no sudo needed).
# 2. Pulls the latest code for the checked-out branch (main).
# 3. Installs packages if package-lock.json changed, then builds.
# 4. Runs the server until you press Ctrl+C or close the SSH window.
#
# The database lives in ~/comp3670-data/app.db, outside the repo, so it survives
# git pulls and re-clones. Everyone who joins while it's running shares it.
set -euo pipefail

PORT="${SERVER_PORT:-36722}"
PUBLIC_HOST="${PUBLIC_HOST:-delta.cs.uwindsor.ca}"
DATA_DIR="${DATA_DIR:-$HOME/comp3670-data}"
NODE_DIR="$HOME/.local/node"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
URL="http://$PUBLIC_HOST:$PORT"

say() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }

# --- 1. Node ---------------------------------------------------------------
export PATH="$NODE_DIR/bin:$PATH"

node_ok() {
  command -v node >/dev/null 2>&1 &&
    node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>22||(a===22&&b>=13)?0:1)'
}

if ! node_ok; then
  say "Installing Node 24 into $NODE_DIR (one time only)"
  tarball=$(curl -fsSL https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt |
    grep -o 'node-v[0-9.]*-linux-x64.tar.xz' | head -1)
  mkdir -p "$NODE_DIR"
  curl -fsSL "https://nodejs.org/dist/latest-v24.x/$tarball" | tar -xJ -C "$NODE_DIR" --strip-components=1
fi
echo "Node $(node -v)"

# --- Already running? --------------------------------------------------------
if ! node -e "require('net').createServer().once('error',()=>process.exit(1)).listen($PORT,()=>process.exit(0))"; then
  say "Port $PORT is already in use."
  echo "If someone in the group already launched the server, just open: $URL"
  echo "Otherwise another student is using that port. Pick another, e.g.:  DELTA_PORT=36723 npm run delta"
  exit 1
fi

# --- 2. Latest code ------------------------------------------------------------
cd "$REPO_DIR"
say "Pulling latest code ($(git rev-parse --abbrev-ref HEAD))"
# The campus network sometimes stalls connections to GitHub. Give up after 60s and
# start with the code already on Delta rather than hanging forever.
if ! GIT_SSH_COMMAND="ssh -o ConnectTimeout=15 -o ServerAliveInterval=10 -o ServerAliveCountMax=3" \
  timeout 60 git pull --ff-only; then
  echo "Could not pull from GitHub (timed out or failed). Starting with the code already on Delta:"
  git log -1 --format='  %h %s (%cr)'
fi

# --- 3. Install and build --------------------------------------------------------
lock_hash=$(sha256sum package-lock.json | cut -d' ' -f1)
if [ ! -f node_modules/.lock-hash ] || [ "$(cat node_modules/.lock-hash)" != "$lock_hash" ]; then
  say "Installing packages (package-lock.json changed)"
  npm ci --no-audit --no-fund
  echo "$lock_hash" > node_modules/.lock-hash
fi

say "Building"
npm run build --silent

# --- 4. Run -----------------------------------------------------------------------
mkdir -p "$DATA_DIR"
say "Server is starting. Everyone on the UWindsor VPN or campus network can join at:"
printf '\n      \033[1;32m%s\033[0m\n\n' "$URL"
echo "Database: $DATA_DIR/app.db"
echo "Press Ctrl+C (or close this window) to stop the server."

cd server
export NODE_ENV=production SERVER_PORT="$PORT" DB_PATH="$DATA_DIR/app.db"
# nice: Delta is shared by all students, so run at lower priority.
exec nice -n 10 node --env-file-if-exists=.env dist/index.js
