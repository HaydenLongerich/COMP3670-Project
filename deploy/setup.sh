#!/usr/bin/env bash
# One-time setup of Handshake on the group VM (grp22.cs.uwindsor.ca).
# Run from your home folder on the VM:   sudo bash setup.sh
#
# What it does (safe to run again; finished steps are skipped):
#   1. Installs Nginx, git and Node 24 (Node goes in /usr/local, from nodejs.org).
#   2. Creates a locked-down system user "handshake" that runs the app.
#   3. Makes a read-only GitHub deploy key and waits for you to add it to the repo.
#   4. Clones the repo to /opt/handshake/app, installs packages and builds.
#   5. Installs the app as a systemd service (always on, restarts if it crashes),
#      plus a timer that checks GitHub main every 5 minutes and redeploys new commits.
#   6. Puts Nginx in front with the school's SSL certificate (HTTPS + WebSockets).
#
# Override anything with environment variables, e.g.
#   sudo CERT=/path/fullchain.pem KEY=/path/private.key bash setup.sh
set -euo pipefail

REPO="${REPO:-git@github.com:HaydenLongerich/COMP3670-Project.git}"
BRANCH="${BRANCH:-main}"
DOMAIN="${DOMAIN:-grp22.cs.uwindsor.ca}"
CERT_DIR="${CERT_DIR:-/etc/ssl/certs/grp22}"
APP_USER=handshake
APP_HOME=/opt/handshake
APP_DIR=$APP_HOME/app
DATA_DIR=/var/lib/handshake
ENV_FILE=/etc/handshake.env
NODE_MAJOR=24

say() { printf '\n\033[1;35m==> %s\033[0m\n' "$*"; }
die() { printf '\n\033[1;31mError: %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "Run this with sudo:  sudo bash setup.sh"
command -v apt-get >/dev/null || die "This script expects Ubuntu/Debian (apt-get). Tell Hayden which Linux this VM runs."

# --- 1. Packages ---------------------------------------------------------------------------
say "Installing Nginx, git and tools"
apt-get update -qq
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nginx git curl ca-certificates xz-utils >/dev/null

node_ok() {
  command -v node >/dev/null &&
    node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>22||(a===22&&b>=13)?0:1)'
}
if ! node_ok; then
  say "Installing Node $NODE_MAJOR into /usr/local"
  arch=$(uname -m)
  case "$arch" in
    x86_64) narch=x64 ;;
    aarch64) narch=arm64 ;;
    *) die "Unsupported CPU: $arch" ;;
  esac
  tarball=$(curl -fsSL "https://nodejs.org/dist/latest-v$NODE_MAJOR.x/SHASUMS256.txt" |
    grep -o "node-v[0-9.]*-linux-$narch.tar.xz" | head -1)
  curl -fsSL "https://nodejs.org/dist/latest-v$NODE_MAJOR.x/$tarball" |
    tar -xJ -C /usr/local --strip-components=1
fi
echo "Node $(node -v), npm $(npm -v)"

# --- 2. App user and folders ---------------------------------------------------------------
if ! id "$APP_USER" >/dev/null 2>&1; then
  say "Creating system user '$APP_USER'"
  useradd --system --home-dir "$APP_HOME" --create-home --shell /usr/sbin/nologin "$APP_USER"
fi
install -d -o "$APP_USER" -g "$APP_USER" -m 750 "$APP_HOME" "$DATA_DIR"
as_app() { runuser -u "$APP_USER" -- "$@"; }

# --- 3. Deploy key -------------------------------------------------------------------------
KEY_FILE=$APP_HOME/.ssh/id_ed25519
if [ ! -f "$KEY_FILE" ]; then
  say "Making a read-only GitHub deploy key for the VM"
  install -d -o "$APP_USER" -g "$APP_USER" -m 700 "$APP_HOME/.ssh"
  as_app ssh-keygen -t ed25519 -N "" -C "grp22-vm-deploy" -f "$KEY_FILE" >/dev/null
fi

# Reach GitHub over SSH: port 22 if it answers, else GitHub's port-443 SSH (some campus networks
# stall one of them). Short timeouts so nothing hangs forever.
SSH_CFG=$APP_HOME/.ssh/config
# ssh always exits non-zero here (no shell access, or key not added yet), so capture its output
# first and only look at the text; piping it straight into grep fails under 'set -o pipefail'.
reach() {
  local out
  out=$(as_app timeout 20 ssh -o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=accept-new \
    -p "$2" -T "git@$1" 2>&1 || true)
  grep -qiE "successfully authenticated|permission denied" <<<"$out"
}
if [ ! -f "$SSH_CFG" ]; then
  say "Checking how this VM can reach GitHub"
  if reach github.com 22; then
    printf 'Host github.com\n  ConnectTimeout 15\n  ServerAliveInterval 15\n' > "$SSH_CFG"
    echo "GitHub SSH on port 22 works."
  elif reach ssh.github.com 443; then
    printf 'Host github.com\n  HostName ssh.github.com\n  Port 443\n  ConnectTimeout 15\n  ServerAliveInterval 15\n' > "$SSH_CFG"
    echo "Port 22 is blocked; using GitHub's SSH on port 443."
  else
    die "This VM can't reach GitHub over SSH (ports 22 and 443). Ask the CS department to allow outgoing SSH to github.com."
  fi
  chown "$APP_USER:$APP_USER" "$SSH_CFG"
  chmod 600 "$SSH_CFG"
fi

if [ ! -d "$APP_DIR/.git" ]; then
  until as_app git ls-remote "$REPO" >/dev/null 2>&1; do
    say "Add this key to GitHub: repo Settings > Deploy keys > Add deploy key (leave 'Allow write access' OFF)"
    echo
    cat "$KEY_FILE.pub"
    echo
    read -r -p "Press Enter once it's added (Ctrl+C to stop)... " _
  done

  # --- 4. Clone and build ------------------------------------------------------------------
  say "Cloning $BRANCH to $APP_DIR"
  as_app git clone --branch "$BRANCH" "$REPO" "$APP_DIR"
fi

say "Installing packages and building"
cd "$APP_DIR"
as_app npm ci --no-audit --no-fund
as_app npm run build

# --- 5. Settings, service and auto-update --------------------------------------------------
if [ ! -f "$ENV_FILE" ]; then
  say "Writing $ENV_FILE"
  cat > "$ENV_FILE" <<EOF
NODE_ENV=production
SERVER_PORT=3001
HOST=127.0.0.1
TRUST_PROXY=1
DB_PATH=$DATA_DIR/app.db
EOF
  chmod 640 "$ENV_FILE"
  chgrp "$APP_USER" "$ENV_FILE"
fi

say "Installing systemd service and update timer"
install -m 644 "$APP_DIR/deploy/handshake.service" /etc/systemd/system/handshake.service
install -m 644 "$APP_DIR/deploy/handshake-update.service" /etc/systemd/system/handshake-update.service
install -m 644 "$APP_DIR/deploy/handshake-update.timer" /etc/systemd/system/handshake-update.timer
systemctl daemon-reload
systemctl enable --now handshake.service
systemctl enable --now handshake-update.timer

# --- 6. Nginx with the school's certificate ------------------------------------------------
pick() { find "$1" -maxdepth 1 -type f \( "${@:2}" \) 2>/dev/null | sort | head -1; }
CERT="${CERT:-$(pick "$CERT_DIR" -iname '*fullchain*')}"
CERT="${CERT:-$(pick "$CERT_DIR" \( -iname '*.crt' -o -iname '*.pem' -o -iname '*.cer' \) -not -iname '*key*' -not -iname '*chain*')}"
KEY="${KEY:-$(pick "$CERT_DIR" \( -iname '*.key' -o -iname '*key*.pem' \))}"
KEY="${KEY:-$(pick /etc/ssl/private \( -iname '*grp22*' -o -iname "*$DOMAIN*" \))}"
if [ -z "$CERT" ] || [ -z "$KEY" ]; then
  echo "Found in $CERT_DIR:"
  ls -l "$CERT_DIR" || true
  die "Couldn't pick the certificate and key. Re-run with CERT=... KEY=... (see deploy/README.md)."
fi
echo "Certificate: $CERT"
echo "Private key: $KEY"

say "Configuring Nginx for https://$DOMAIN"
sed -e "s|__DOMAIN__|$DOMAIN|g" -e "s|__CERT__|$CERT|g" -e "s|__KEY__|$KEY|g" \
  "$APP_DIR/deploy/nginx.conf.template" > /etc/nginx/sites-available/handshake
ln -sf /etc/nginx/sites-available/handshake /etc/nginx/sites-enabled/handshake
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl enable nginx >/dev/null
systemctl reload nginx || systemctl restart nginx

if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
  say "Opening ports 80 and 443 in the firewall"
  ufw allow 'Nginx Full' >/dev/null
fi

# --- Check ---------------------------------------------------------------------------------
sleep 2
if curl -fsS --max-time 5 http://127.0.0.1:3001/api/health >/dev/null; then
  say "Done! Handshake is running at https://$DOMAIN"
  echo "Status:   sudo systemctl status handshake"
  echo "Logs:     sudo journalctl -u handshake -f"
  echo "Updates:  automatic every 5 minutes from GitHub '$BRANCH' (or now: sudo systemctl start handshake-update)"
else
  die "The app isn't answering on port 3001. See: sudo journalctl -u handshake -n 50"
fi
