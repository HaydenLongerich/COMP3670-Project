#!/usr/bin/env bash
# Redeploy Handshake when GitHub's branch has new commits. Run by handshake-update.timer every
# 5 minutes (as root), or by hand:  sudo systemctl start handshake-update
#
# If the new version fails to install or build, it goes back to the previous commit, rebuilds
# that, and keeps the site running on the old version. The database is never touched.
set -euo pipefail
# Node lives in /usr/local/bin and runuser in /usr/sbin; make sure both are found under systemd.
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

APP_USER=handshake
APP_DIR=/opt/handshake/app
BRANCH="${BRANCH:-main}"
as_app() { runuser -u "$APP_USER" -- "$@"; }

cd "$APP_DIR"
as_app git fetch --quiet origin "$BRANCH"

current=$(as_app git rev-parse HEAD)
latest=$(as_app git rev-parse "origin/$BRANCH")
[ "$current" = "$latest" ] && exit 0 # nothing new

echo "Updating $(as_app git log -1 --format='%h' "$current") -> $(as_app git log -1 --format='%h %s' "$latest")"
lock_before=$(as_app git rev-parse "$current:package-lock.json")

build() {
  if [ "$(as_app git rev-parse HEAD:package-lock.json)" != "$lock_before" ] || [ ! -d node_modules ]; then
    as_app npm ci --no-audit --no-fund
  fi
  as_app npm run build
}

as_app git reset --quiet --hard "$latest"
if build; then
  systemctl restart handshake
  echo "Deployed $(as_app git log -1 --format='%h %s')"
else
  echo "Build failed; going back to $(as_app git log -1 --format='%h' "$current")" >&2
  as_app git reset --quiet --hard "$current"
  lock_before=$(as_app git rev-parse "$latest:package-lock.json") # force a reinstall if needed
  build
  systemctl restart handshake
  exit 1
fi
