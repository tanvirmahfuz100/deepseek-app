const { app, BrowserWindow, globalShortcut, Tray, Menu, ipcMain, session, shell, dialog, nativeImage } = require('electron');
const Store = require('electron-store');
const path = require('path');

const APP_ICON_PATH = path.join(__dirname, 'assets', 'deepseek-icon.png');

// --- CONSTANTS ---
const CONFIG = {
  DOMAIN_WHITELIST: ['chat.deepseek.com', 'accounts.google.com', 'google.com'],
  DEEPSEEK_URL: 'https://chat.deepseek.com/',
  WINDOW: {
    WIDTH: 900,
    HEIGHT: 700,
    MIN_WIDTH: 600,
    MIN_HEIGHT: 500
  },
  DEFAULT_SHORTCUTS: {
    open: 'Alt+Space',
    minimize: 'Alt+Shift+M',
    newChat: 'Alt+Shift+N'
  },
  FALLBACK_OPEN_SHORTCUTS: [
    'Alt+Shift+Space',
    'CommandOrControl+Space',
    'Alt+Shift+D'
  ],
  USER_AGENT: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
};

// Config store
const store = new Store({
  defaults: {
    openShortcut: CONFIG.DEFAULT_SHORTCUTS.open,
    minimizeShortcut: CONFIG.DEFAULT_SHORTCUTS.minimize,
    newChatShortcut: CONFIG.DEFAULT_SHORTCUTS.newChat
  }
});

let mainWindow = null;
let tray = null;
let shortcutsRegistered = false;

// --- APP LOGIC ---

// Single instance lock
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  function createWindow() {
    mainWindow = new BrowserWindow({
      width: CONFIG.WINDOW.WIDTH,
      height: CONFIG.WINDOW.HEIGHT,
      minWidth: CONFIG.WINDOW.MIN_WIDTH,
      minHeight: CONFIG.WINDOW.MIN_HEIGHT,
      show: false,
      frame: true,
      resizable: true,
      title: 'DeepSeek App by Velcyne',
      icon: APP_ICON_PATH,
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: false,
        webSecurity: true,
        partition: 'persist:deepseek'
      }
    });

    // --- Anti-fingerprint injection to bypass "Abnormal usage environment" ---
    const antiDetectJS = `
      // Hide webdriver flag
      Object.defineProperty(navigator, 'webdriver', { get: () => false });

      // Spoof plugins (Chrome normally has plugins)
      Object.defineProperty(navigator, 'plugins', {
        get: () => {
          const plugins = [
            { name: 'Chrome PDF Plugin', filename: 'internal-pdf-viewer', description: 'Portable Document Format' },
            { name: 'Chrome PDF Viewer', filename: 'mhjfbmdgcfjbbpaeojofohoefgiehjai', description: '' },
            { name: 'Native Client', filename: 'internal-nacl-plugin', description: '' }
          ];
          plugins.length = 3;
          return plugins;
        }
      });

      // Spoof mimeTypes
      Object.defineProperty(navigator, 'mimeTypes', {
        get: () => {
          const mimeTypes = [
            { type: 'application/pdf', suffixes: 'pdf', description: 'Portable Document Format' },
            { type: 'application/x-google-chrome-pdf', suffixes: 'pdf', description: 'Portable Document Format' }
          ];
          mimeTypes.length = 2;
          return mimeTypes;
        }
      });

      // Spoof languages
      Object.defineProperty(navigator, 'languages', { get: () => ['en-US', 'en'] });
      Object.defineProperty(navigator, 'language', { get: () => 'en-US' });

      // Spoof chrome runtime (DeepSeek checks for window.chrome)
      if (!window.chrome) {
        window.chrome = {};
      }
      if (!window.chrome.runtime) {
        window.chrome.runtime = {
          connect: function() {},
          sendMessage: function() {},
          id: undefined
        };
      }

      // Spoof permissions API
      if (navigator.permissions) {
        const originalQuery = navigator.permissions.query.bind(navigator.permissions);
        navigator.permissions.query = (parameters) => {
          if (parameters.name === 'notifications') {
            return Promise.resolve({ state: Notification.permission });
          }
          return originalQuery(parameters);
        };
      }

      // Hide Electron from the user agent in the renderer
      Object.defineProperty(navigator, 'userAgent', {
        get: () => '${CONFIG.USER_AGENT}'
      });

      // Remove Electron-specific properties
      delete window.process;
      delete window.require;
      delete window.__electron_webpack_devserver_url;
      delete window.module;
    `;

    mainWindow.webContents.on('did-start-navigation', () => {
      mainWindow.webContents.executeJavaScript(antiDetectJS).catch(() => {});
    });

    mainWindow.webContents.on('dom-ready', () => {
      mainWindow.webContents.executeJavaScript(antiDetectJS).catch(() => {});
    });

    // Security: Handle internal navigation with safety checks
    mainWindow.webContents.on('will-navigate', (event, url) => {
      try {
        const parsedUrl = new URL(url);
        // Allow empty hostname (like about:blank) but block unknown external domains
        if (parsedUrl.hostname && !CONFIG.DOMAIN_WHITELIST.some(domain => parsedUrl.hostname.endsWith(domain))) {
          event.preventDefault();
          shell.openExternal(url);
        }
      } catch (e) {
        if (url !== 'about:blank') event.preventDefault();
      }
    });

    // Hide menu bar by default
    mainWindow.setMenuBarVisibility(false);
    mainWindow.setAutoHideMenuBar(true);

    // Handle Authorization popups and external links
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith('https://accounts.google.com') || 
          url.includes('google.com/accounts') ||
          url.includes('deepseek.com/login')) {
        return { 
          action: 'allow',
          overrideBrowserWindowOptions: {
            autoHideMenuBar: true,
            title: 'DeepSeek App by Velcyne - Authorization',
            icon: APP_ICON_PATH
          }
        };
      }
      shell.openExternal(url);
      return { action: 'deny' };
    });

    // Handle load failures
    mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
      console.error(`[DeepSeek] Failed to load ${validatedURL}: ${errorDescription} (${errorCode})`);
    });

    // Load DeepSeek Chat
    mainWindow.loadURL(CONFIG.DEEPSEEK_URL);
    mainWindow.setIcon(APP_ICON_PATH);

    // Hide window instead of closing when user clicks X
    mainWindow.on('close', (event) => {
      if (!app.isQuitting) {
        event.preventDefault();
        mainWindow.hide();
      }
      return false;
    });

    mainWindow.on('ready-to-show', () => {
      const args = process.argv;
      const isHiddenStartup = args.includes('--hidden') || args.includes('/hidden');
      
      if (isHiddenStartup) {
        console.log('[DeepSeek] Starting in hidden mode...');
        if (mainWindow) mainWindow.hide();
      } else {
        console.log('[DeepSeek] Starting in normal mode...');
        setTimeout(() => {
          if (mainWindow && !mainWindow.isVisible()) {
            mainWindow.show();
          }
        }, 500);
      }
    });
  }

  // Function to toggle window visibility
  function toggleWindow() {
    if (!mainWindow) return;

    if (mainWindow.isVisible()) {
      if (mainWindow.isFocused()) {
        mainWindow.hide();
      } else {
        mainWindow.show();
        mainWindow.focus();
      }
    } else {
      mainWindow.show();
      mainWindow.focus();
    }
  }

  // Register global shortcuts from stored config
  function registerShortcuts() {
    if (shortcutsRegistered) {
      globalShortcut.unregisterAll();
    }

    let openShortcut = store.get('openShortcut');
    const minimizeShortcut = store.get('minimizeShortcut');
    const newChatShortcut = store.get('newChatShortcut');

    const registerSingleShortcut = (accelerator, handler, label) => {
      if (!accelerator) {
        return false;
      }

      const ok = globalShortcut.register(accelerator, handler);
      if (!ok || !globalShortcut.isRegistered(accelerator)) {
        console.warn(`[DeepSeek] Failed to register ${label} shortcut: ${accelerator}`);
        return false;
      }

      return true;
    };

    // Register open/show shortcut - now toggles
    if (openShortcut) {
      const openHandler = () => {
        toggleWindow();
      };

      if (!registerSingleShortcut(openShortcut, openHandler, 'open')) {
        const fallbackShortcuts = CONFIG.FALLBACK_OPEN_SHORTCUTS.filter(
          (candidate) => candidate !== openShortcut
        );

        for (const fallback of fallbackShortcuts) {
          if (registerSingleShortcut(fallback, openHandler, 'open (fallback)')) {
            console.warn(`[DeepSeek] Open shortcut fallback applied: ${fallback}`);
            openShortcut = fallback;
            store.set('openShortcut', fallback);
            break;
          }
        }
      }
    }

    // Register minimize shortcut
    if (minimizeShortcut && minimizeShortcut !== openShortcut) {
      registerSingleShortcut(minimizeShortcut, () => {
        if (mainWindow && mainWindow.isVisible()) {
          mainWindow.minimize();
        }
      }, 'minimize');
    }

    // Register new chat shortcut
    if (newChatShortcut) {
      registerSingleShortcut(newChatShortcut, () => {
        if (mainWindow && mainWindow.webContents) {
          mainWindow.webContents.send('trigger-new-chat');
          if (!mainWindow.isVisible()) {
            mainWindow.show();
          }
          if (mainWindow.isMinimized()) {
            mainWindow.restore();
          }
          mainWindow.focus();
        }
      }, 'new chat');
    }

    shortcutsRegistered = true;
  }

  // Create system tray icon with menu
  function createTray() {
    const traySize = process.platform === 'linux' ? 24 : 16;
    let trayIcon = nativeImage.createFromPath(APP_ICON_PATH);

    // Some Linux desktop environments ignore oversized tray icons.
    if (!trayIcon.isEmpty()) {
      trayIcon = trayIcon.resize({ width: traySize, height: traySize });
    } else {
      trayIcon = APP_ICON_PATH;
    }

    tray = new Tray(trayIcon);
    const contextMenu = Menu.buildFromTemplate([
      { label: 'Show/Hide', click: () => toggleWindow() },
      { label: 'New Chat', click: () => { mainWindow.webContents.send('trigger-new-chat'); mainWindow.show(); mainWindow.focus(); } },
      { label: 'Settings', click: () => openSettingsWindow() },
      { type: 'separator' },
      { label: 'Quit', click: () => { app.isQuitting = true; app.quit(); } }
    ]);
    tray.setToolTip('DeepSeek App by Velcyne');
    tray.setContextMenu(contextMenu);
    tray.on('click', () => {
      if (process.platform === 'darwin') {
        toggleWindow(); // Keep the toggle logic, could also be right-click
      } else {
        toggleWindow();
      }
    });
  }

  // Settings window
  let settingsWindow = null;
  function openSettingsWindow() {
    if (settingsWindow) {
      settingsWindow.focus();
      return;
    }

    settingsWindow = new BrowserWindow({
      width: 500,
      height: 400,
      parent: mainWindow,
      modal: true,
      show: false,
      resizable: false,
      icon: APP_ICON_PATH,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        preload: path.join(__dirname, 'preload.js')
      }
    });

    settingsWindow.loadFile(path.join(__dirname, 'settings.html'));
    settingsWindow.once('ready-to-show', () => {
      settingsWindow.show();
    });

    settingsWindow.on('closed', () => {
      settingsWindow = null;
    });
  }

  // IPC handlers for settings
  ipcMain.on('get-shortcuts', (event) => {
    event.returnValue = {
      open: store.get('openShortcut'),
      minimize: store.get('minimizeShortcut'),
      newChat: store.get('newChatShortcut')
    };
  });

  ipcMain.on('save-shortcuts', (event, shortcuts) => {
    store.set('openShortcut', shortcuts.open);
    store.set('minimizeShortcut', shortcuts.minimize);
    store.set('newChatShortcut', shortcuts.newChat);
    registerShortcuts(); 
    if (settingsWindow) settingsWindow.close();
  });

  ipcMain.on('new-chat-failed', () => {
    dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: 'New Chat',
      message: 'Could not automatically trigger a new chat. The DeepSeek page might have updated or is still loading.',
      buttons: ['OK']
    });
  });

  // App lifecycle
  app.whenReady().then(() => {
    if (process.platform === 'linux') {
      app.setName('DeepSeek App by Velcyne');
    }

    // Set realistic User Agent globally to avoid CloudFront 403
    try {
      session.defaultSession.setUserAgent(CONFIG.USER_AGENT);
    } catch (e) {
      console.error('[DeepSeek] Failed to set User Agent:', e);
    }

    createWindow();
    createTray();
    registerShortcuts();

    if (app.isPackaged) {
      app.setLoginItemSettings({
        openAtLogin: true,
        path: app.getPath('exe'),
        args: ['--hidden']
      });
    } else {
      console.log('[DeepSeek] Skipping login item settings in dev mode...');
    }
  });

  app.on('window-all-closed', (event) => {
    event.preventDefault();
  });

  app.on('before-quit', () => {
    app.isQuitting = true;
  });

  app.on('activate', () => {
    if (mainWindow === null) {
      createWindow();
    } else {
      mainWindow.show();
    }
  });
}
