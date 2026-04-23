#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
AUTOSTART_DIR="$HOME/.config/autostart"
DESKTOP_FILE="$AUTOSTART_DIR/deepseek-app-by-velcyne.desktop"
LAUNCHER_SCRIPT="$SCRIPT_DIR/deepseek-velcyne.sh"

if [ ! -f "$LAUNCHER_SCRIPT" ]; then
	echo "Launcher script not found: $LAUNCHER_SCRIPT"
	exit 1
fi

chmod +x "$LAUNCHER_SCRIPT"

mkdir -p "$AUTOSTART_DIR"

cat > "$DESKTOP_FILE" <<EOF
[Desktop Entry]
Type=Application
Name=DeepSeek App by Velcyne
Comment=DeepSeek AI Chat with global hotkeys
Exec=/bin/bash "$LAUNCHER_SCRIPT" --hidden
Path=$SCRIPT_DIR
Icon=$SCRIPT_DIR/assets/deepseek-icon.png
Terminal=false
StartupNotify=false
X-GNOME-Autostart-enabled=true
Categories=Network;Utility;
EOF

echo "Created autostart entry at: $DESKTOP_FILE"
echo "If it is already open in Startup Applications, refresh the entry or re-add it from that file."
