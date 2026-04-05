const { app, BrowserWindow, globalShortcut, Tray, Menu, nativeImage } = require('electron');
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
  process.exit(0);
}
const path = require('path');
const fs = require('fs');
const { startServer } = require('./server');

// Force software rendering to avoid GPU/driver issues
app.commandLine.appendSwitch('disable-gpu');
app.disableHardwareAcceleration();

let mainWindow = null;
let tray = null;
app.isQuitting = false;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1000,
    height: 750,
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    icon: path.join(__dirname, 'build', 'icon.png')
  });

  mainWindow.loadURL('http://localhost:3002');

  mainWindow.once('ready-to-show', () => {
    mainWindow.hide();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.on('close', (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
    return false;
  });
}

function createTray() {
  let iconPath = path.join(__dirname, 'build', 'icon.png');
  let trayIcon;

  if (fs.existsSync(iconPath)) {
    trayIcon = nativeImage.createFromPath(iconPath);
  } else {
    // Create a simple 16x16 empty icon as fallback (tray will show blank but works)
    trayIcon = nativeImage.createEmpty();
  }

  tray = new Tray(trayIcon);
  const contextMenu = Menu.buildFromTemplate([
    { label: 'Show JShare', click: () => { mainWindow.show(); } },
    { label: 'Hide', click: () => { mainWindow.hide(); } },
    { type: 'separator' },
    { label: 'Quit', click: () => { app.isQuitting = true; app.quit(); } }
  ]);
  tray.setToolTip('JShare – Offline Sharing');
  tray.setContextMenu(contextMenu);
  tray.on('click', () => {
    if (mainWindow.isVisible()) {
      mainWindow.hide();
    } else {
      mainWindow.show();
    }
  });
}

// App ready
app.whenReady().then(() => {
  startServer();
  createWindow();
  createTray();

  // Try multiple shortcuts
  const shortcuts = ['CmdOrCtrl+Shift+K', 'Alt+Shift+J', 'Ctrl+Alt+J'];
  let registered = false;
  for (const shortcut of shortcuts) {
    registered = globalShortcut.register(shortcut, () => {
      if (mainWindow) {
        if (mainWindow.isVisible()) {
          mainWindow.hide();
        } else {
          mainWindow.show();
          mainWindow.focus();
        }
      }
    });
    if (registered) {
      console.log(`Shortcut registered: ${shortcut}`);
      break;
    }
  }
  if (!registered) console.error('No shortcut could be registered');
});

// Global event handlers (outside whenReady)
app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (mainWindow === null) createWindow();
});