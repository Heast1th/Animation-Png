import { app, BrowserWindow } from 'electron';
import { startServer } from '../server.mjs';

let server = null;
let serverPromise = null;

function ensureServer() {
  if (!serverPromise) {
    serverPromise = startServer(0).then(({ server: startedServer, port }) => {
      server = startedServer;
      return port;
    });
  }
  return serverPromise;
}

async function createWindow() {
  const port = await ensureServer();
  const window = new BrowserWindow({
    width: 1280,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    title: 'Animation PNG',
    backgroundColor: '#0b1020',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  await window.loadURL(`http://127.0.0.1:${port}`);
}

function reportError(error) {
  console.error(error);
  app.quit();
}

app.whenReady().then(() => {
  createWindow().catch(reportError);
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow().catch(reportError);
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('will-quit', () => {
  if (server) server.close();
});
