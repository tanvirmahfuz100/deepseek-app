# DeepSeek App by Velcyne

Desktop wrapper for DeepSeek Chat built with Electron. The app uses a tray icon, global shortcuts, and a settings window for shortcut management.

## Features

- Open or hide the chat window with a global shortcut
- Minimize the app to the system tray
- Start a new chat from a shortcut
- Change shortcuts from the settings window
- Run hidden at startup on Linux

## Requirements

- Node.js 18 or later
- npm 9 or later

## Install

```bash
npm install
```

## Run

```bash
npm start
```

Platform launchers:

- Linux:
```bash
npm run start:linux
```

- Windows:
```powershell
npm run start:windows
```

## Default Shortcuts

- Open or show: `Alt+Space`
- Minimize: `Alt+Shift+M`
- New chat: `Alt+Shift+N`

If a shortcut conflicts with your desktop environment, open Settings and change it there.

## Build

```bash
npm run build
```

Platform builds:

- Linux:
```bash
npm run build:linux
```

- Windows:
```powershell
npm run build:win
```

Build output is written to `dist/`.

## Linux Autostart

To create a hidden autostart entry on Linux, run:

```bash
bash install-autostart.sh
```

The installer creates a desktop entry that starts the app through `deepseek-velcyne.sh` with `--hidden`.

## Project Files

- `main.js`: Electron main process
- `preload.js`: renderer bridge
- `settings.html` and `settings.js`: settings UI
- `assets/deepseek-icon.png`: app icon
- `deepseek-velcyne.sh`: Linux launcher
- `deepseek-velcyne.cmd`: Windows launcher
- `install-autostart.sh`: Linux autostart installer

## License

MIT. See `LICENSE`.
