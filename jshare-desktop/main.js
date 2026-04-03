const { app, BrowserWindow, globalShortcut, Tray, Menu } = require('electron');
const path = require('path');
const { startServer } = require('./server');

let mainWindow = null;
let tray = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1000,
    height: 750,
    show: false, // start hidden
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    icon: path.join(__dirname, 'build', 'icon.png')
  });

  mainWindow.loadURL('http://localhost:3002');

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Hide window instead of closing when user clicks close button
  mainWindow.on('close', (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
    return false;
  });
}

function createTray() {
  // Use a default icon if you don't have one; we'll create a simple placeholder
  const iconPath = path.join(__dirname, 'build', 'icon.png');
  tray = new Tray(iconPath);
  const contextMenu = Menu.buildFromTemplate([
    { label: 'Show JShare', click: () => { mainWindow.show(); } },
    { label: 'Hide', click: () => { mainWindow.hide(); } },
    { type: 'separator' },
    { label: 'Quit', click: () => { app.isQuitting = true; app.quit(); } }
  ]);
  tray.setToolTip('JShare – Offline Sharing');
  tray.setContextMenu(contextMenu);
  tray.on('click', () => {
    mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show();
  });
}

app.whenReady().then(() => {
  startServer();
  createWindow();
  createTray();

  // Global shortcut: Ctrl+Shift+J
  const shortcut = 'Ctrl+Shift+J';
  const ret = globalShortcut.register(shortcut, () => {
    if (mainWindow) {
      if (mainWindow.isVisible()) {
        mainWindow.hide();
      } else {
        mainWindow.show();
      }
    }
  });
  if (!ret) console.log('Shortcut registration failed');
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// On macOS, keep app active even when all windows are closed
app.on('activate', () => {
  if (mainWindow === null) createWindow();
});

// Flag to know if user wants to quit
app.isQuitting = false;