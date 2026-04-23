#!/bin/bash
# DeepSeek App by Velcyne - Launcher Script
APP_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$APP_DIR"

# Prefer the packaged Electron binary to avoid PATH and shell profile issues
# during login-time autostart sessions.
if [ -x "$APP_DIR/node_modules/electron/dist/electron" ]; then
	exec "$APP_DIR/node_modules/electron/dist/electron" . "$@"
fi

if [ -x "$APP_DIR/node_modules/.bin/electron" ]; then
	exec "$APP_DIR/node_modules/.bin/electron" . "$@"
fi

if command -v electron >/dev/null 2>&1; then
	exec "$(command -v electron)" . "$@"
fi

if command -v npx >/dev/null 2>&1; then
	exec npx electron . "$@"
fi

echo "[DeepSeek] Could not start: Electron runtime not found."
echo "[DeepSeek] Run 'npm install' in $APP_DIR, or install Electron globally."
exit 1
