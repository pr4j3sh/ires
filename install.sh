#!/usr/bin/env bash
set -euo pipefail

SERVICE_NAME="ires"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$SCRIPT_DIR"
UNIT_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
UNIT_PATH="$UNIT_DIR/$SERVICE_NAME.service"
CONFIG_PATH="$REPO_DIR/config.yaml"
DATA_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/ires"

log() { printf "\n==> %s\n" "$*"; }
warn() { printf "\n[warn] %s\n" "$*" >&2; }
fail() { printf "\n[error] %s\n" "$*" >&2; exit 1; }

need_cmd() {
  command -v "$1" >/dev/null 2>&1 || fail "Missing required command: $1"
}

version_ge() {
  [ "$(printf '%s\n' "$2" "$1" | sort -V | head -n1)" = "$2" ]
}

log "ires installer/updater"
cd "$REPO_DIR"

need_cmd git
need_cmd node
need_cmd npm
need_cmd systemctl

NODE_BIN="$(command -v node)"
NPM_BIN="$(command -v npm)"
GH_BIN="$(command -v gh || true)"
OPENCODE_BIN="$(command -v opencode || true)"

NODE_VERSION="$($NODE_BIN -v | sed 's/^v//')"
version_ge "$NODE_VERSION" "22.0.0" || fail "Node.js >= 22 is required (found v$NODE_VERSION)"

if [ -z "$GH_BIN" ]; then
  warn "gh CLI not found. Scanning/posting will fail until gh is installed and authenticated."
fi
if [ -z "$OPENCODE_BIN" ]; then
  warn "opencode CLI not found. Draft generation will fail until OpenCode is installed, unless ai.provider=command is configured."
fi

if [ ! -f "$CONFIG_PATH" ]; then
  log "Creating config.yaml from config.example.yaml"
  cp "$REPO_DIR/config.example.yaml" "$CONFIG_PATH"
fi

if git -C "$REPO_DIR" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  if git -C "$REPO_DIR" remote get-url origin >/dev/null 2>&1; then
    if [ -z "$(git -C "$REPO_DIR" status --porcelain)" ]; then
      log "Updating repository (git pull --ff-only)"
      git -C "$REPO_DIR" pull --ff-only || warn "git pull failed; continuing with local code"
    else
      warn "Working tree has local changes; skipping git pull"
    fi
  else
    warn "No git origin remote found; skipping git pull"
  fi
fi

if [ -f "$REPO_DIR/package-lock.json" ]; then
  log "Installing dependencies (npm ci)"
  npm ci
else
  log "Installing dependencies (npm install)"
  npm install
fi

log "Building web UI"
npm run build

mkdir -p "$UNIT_DIR" "$DATA_DIR"

SERVICE_PATH_VALUE="$PATH"
# Ensure common local bin dirs are included for user services
for p in "$HOME/.local/bin" "$HOME/.opencode/bin" "$HOME/.bun/bin"; do
  case ":$SERVICE_PATH_VALUE:" in
    *":$p:"*) ;;
    *) SERVICE_PATH_VALUE="$p:$SERVICE_PATH_VALUE" ;;
  esac
done

log "Writing systemd user service: $UNIT_PATH"
cat > "$UNIT_PATH" <<UNIT
[Unit]
Description=ires - local issue responder web app
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=$REPO_DIR
Environment=NODE_ENV=production
Environment=IRES_CONFIG_PATH=$CONFIG_PATH
Environment=IRES_DATA_DIR=$DATA_DIR
Environment=PATH=$SERVICE_PATH_VALUE
ExecStart=$NODE_BIN --experimental-sqlite --import tsx src/server/index.ts
Restart=on-failure
RestartSec=3

[Install]
WantedBy=default.target
UNIT

log "Reloading and restarting systemd user service"
systemctl --user daemon-reload
systemctl --user enable "$SERVICE_NAME.service" >/dev/null
systemctl --user restart "$SERVICE_NAME.service"

log "Done"
systemctl --user --no-pager --full status "$SERVICE_NAME.service" | sed -n '1,20p' || true

printf "\nURL: http://localhost:3141\n"
printf "Logs: journalctl --user -u %s -f\n" "$SERVICE_NAME"
printf "Restart: systemctl --user restart %s\n" "$SERVICE_NAME"
printf "Stop: systemctl --user stop %s\n" "$SERVICE_NAME"
printf "Uninstall: systemctl --user disable --now %s && rm -f %s && systemctl --user daemon-reload\n" "$SERVICE_NAME" "$UNIT_PATH"
