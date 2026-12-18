const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require('electron');
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

let ffmpegPath = null;
try {
  ffmpegPath = require('ffmpeg-static');
} catch {
  ffmpegPath = null;
}

const isDev = process.argv.includes('--dev');
let mainWin = null;
let isDirty = false;
let forceQuit = false;
// Only paths the user selected through a native open/save dialog may be
// written again without a dialog. The renderer can never invent a path.
const approvedProjectPaths = new Set();
const MAX_PROJECT_TEXT_BYTES = 96 * 1024 * 1024;
const MAX_EXPORT_BYTES = 256 * 1024 * 1024;

function isTrustedSender(event) {
  const rawUrl = event?.senderFrame?.url || event?.sender?.getURL?.() || '';
  if (!rawUrl) return false;
  let parsed;
  try { parsed = new URL(rawUrl); } catch { return false; }
  if (parsed.protocol === 'file:') return true;
  const origin = parsed.origin;
  if (origin === 'https://tweenlab.netlify.app') return true;
  if (isDev && (origin === 'http://localhost:3000' || origin === 'http://127.0.0.1:3000')) return true;
  const liveUrl = getConfiguredLiveUrl();
  if (liveUrl) {
    try { return origin === new URL(liveUrl).origin && parsed.protocol === 'https:'; } catch { return false; }
  }
  return false;
}

function requireTrustedSender(event) {
  return isTrustedSender(event) ? null : { ok: false, error: 'Untrusted sender' };
}

function safeSuggestedName(name, fallback) {
  const base = path.basename(String(name || fallback)).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim();
  return base || fallback;
}

function isAllowedLiveUrl(rawUrl) {
  if (!rawUrl) return true;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:') return true;
    return parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
  } catch { return false; }
}

function resolveIconPath() {
  const candidates = [
    path.join(__dirname, 'app-public', 'pwa-512x512.png'),
    path.join(__dirname, '..', 'public', 'pwa-512x512.png'),
  ];
  return candidates.find((p) => fs.existsSync(p));
}

function getLocalDistHtml() {
  const packagedHtml = path.join(__dirname, 'app-dist', 'index.html');
  const localDistHtml = path.join(__dirname, '..', 'dist', 'index.html');
  return fs.existsSync(packagedHtml) ? packagedHtml : localDistHtml;
}

function getUserSyncConfigPath() {
  return path.join(app.getPath('userData'), 'live-sync.json');
}

function getConfiguredLiveUrl() {
  const envUrl = (process.env.TWEEN_DESKTOP_URL || process.env.TWEEN_LIVE_URL || '').trim();
  if (isAllowedLiveUrl(envUrl)) return envUrl;
  const candidates = [getUserSyncConfigPath(), path.join(__dirname, 'live-sync.json')];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
        if (parsed && typeof parsed.liveUrl === 'string' && isAllowedLiveUrl(parsed.liveUrl.trim())) {
          return parsed.liveUrl.trim();
        }
      }
    } catch {
      // ignore malformed sync config
    }
  }
  return '';
}

function loadAppContent() {
  if (!mainWin || mainWin.isDestroyed()) return;
  const liveUrl = getConfiguredLiveUrl();
  const localHtml = getLocalDistHtml();
  void mainWin.webContents.session.clearCache().finally(() => {
    if (!mainWin || mainWin.isDestroyed()) return;
    if (isDev) {
      void mainWin.loadURL('http://localhost:3000');
    } else if (liveUrl) {
      const onFail = (_event, _errCode, _errDesc, _url, isMainFrame) => {
        if (!isMainFrame || !mainWin || mainWin.isDestroyed()) return;
        mainWin.webContents.removeListener('did-fail-load', onFail);
        void mainWin.loadFile(localHtml);
      };
      mainWin.webContents.once('did-fail-load', onFail);
      void mainWin.loadURL(liveUrl).catch(() => {
        if (mainWin && !mainWin.isDestroyed()) void mainWin.loadFile(localHtml);
      });
    } else {
      void mainWin.loadFile(localHtml);
    }
  });
}

function sendMenuAction(action) {
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send('desktop:menu-action', action);
  }
}

function buildAppMenu() {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' },
              { type: 'separator' },
              { role: 'hide' },
              { role: 'hideOthers' },
              { role: 'unhide' },
              { type: 'separator' },
              { role: 'quit' },
            ],
          },
        ]
      : []),
    {
      label: 'File',
      submenu: [
        { label: 'New Project', accelerator: 'CmdOrCtrl+N', click: () => sendMenuAction('new') },
        { label: 'Open Project…', accelerator: 'CmdOrCtrl+O', click: () => sendMenuAction('open') },
        { type: 'separator' },
        { label: 'Save', accelerator: 'CmdOrCtrl+S', click: () => sendMenuAction('save') },
        { label: 'Save As…', accelerator: 'CmdOrCtrl+Shift+S', click: () => sendMenuAction('save-as') },
        { type: 'separator' },
        {
          label: 'Export',
          submenu: [
            { label: 'Current Frame (.png)', click: () => sendMenuAction('export-png') },
            { label: 'Animated GIF (.gif)', click: () => sendMenuAction('export-gif') },
            { label: 'Video MP4 (.mp4)', click: () => sendMenuAction('export-mp4') },
            { label: 'PNG Sequence (.zip)', click: () => sendMenuAction('export-zip') },
          ],
        },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit', label: 'Exit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { label: 'Undo', accelerator: 'CmdOrCtrl+Z', click: () => sendMenuAction('undo') },
        { label: 'Redo', accelerator: 'CmdOrCtrl+Y', click: () => sendMenuAction('redo') },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'Playback',
      submenu: [
        { label: 'Play / Stop Animation', click: () => sendMenuAction('play-toggle') },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Help',
      submenu: [
        { label: 'Keyboard Shortcuts', click: () => sendMenuAction('shortcuts') },
        { label: 'Studio Manual & Guide', click: () => sendMenuAction('help') },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  mainWin = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#141519',
    icon: resolveIconPath(),
    title: 'Tween Studio',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  buildAppMenu();

  mainWin.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWin.webContents.on('will-navigate', (event, url) => {
    let parsed;
    try { parsed = new URL(url); } catch { event.preventDefault(); return; }
    const liveUrl = getConfiguredLiveUrl();
    let liveOrigin = '';
    try { liveOrigin = liveUrl ? new URL(liveUrl).origin : ''; } catch {}
    const allowed =
      parsed.protocol === 'file:' ||
      parsed.origin === 'https://tweenlab.netlify.app' ||
      (liveOrigin && parsed.origin === liveOrigin && parsed.protocol === 'https:') ||
      (isDev && (parsed.origin === 'http://localhost:3000' || parsed.origin === 'http://127.0.0.1:3000'));
    if (!allowed) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    }
  });

  mainWin.on('close', (e) => {
    if (forceQuit || !isDirty) return;
    e.preventDefault();
    const choice = dialog.showMessageBoxSync(mainWin, {
      type: 'question',
      buttons: ['Save', "Don't Save", 'Cancel'],
      defaultId: 0,
      cancelId: 2,
      title: 'Unsaved Changes',
      message: 'You have unsaved changes in this project.',
      detail: 'Do you want to save your project file before closing Tween Studio?',
    });
    if (choice === 0) {
      sendMenuAction('save');
    } else if (choice === 1) {
      forceQuit = true;
      mainWin.close();
    }
  });

  loadAppContent();
}

ipcMain.handle('desktop:get-live-sync', (event) => {
  if (!isTrustedSender(event)) return '';
  return getConfiguredLiveUrl();
});

ipcMain.handle('desktop:set-live-sync', async (event, rawUrl) => {
  const denied = requireTrustedSender(event); if (denied) return denied;
  try {
    const cleaned = typeof rawUrl === 'string' ? rawUrl.trim() : '';
    if (!isAllowedLiveUrl(cleaned)) {
      return { ok: false, error: 'Live sync URL must use https:// (http is only allowed for localhost)' };
    }
    const cfgPath = getUserSyncConfigPath();
    await fs.promises.mkdir(path.dirname(cfgPath), { recursive: true });
    await fs.promises.writeFile(cfgPath, JSON.stringify({ liveUrl: cleaned }, null, 2), 'utf8');
    return { ok: true, url: cleaned };
  } catch (err) {
    return { ok: false, error: err?.message || 'Failed to save live sync URL' };
  }
});

ipcMain.handle('desktop:reload-app', async (event) => {
  if (!isTrustedSender(event)) return { ok: false, error: 'Untrusted sender' };
  loadAppContent();
});

ipcMain.on('desktop:has-ffmpeg', (event) => {
  event.returnValue = isTrustedSender(event) && Boolean(ffmpegPath && fs.existsSync(ffmpegPath));
});

ipcMain.on('desktop:set-title', (event, payload) => {
  if (!isTrustedSender(event)) return;
  if (!payload || typeof payload !== 'object') return;
  isDirty = Boolean(payload.dirty);
  if (mainWin && !mainWin.isDestroyed() && typeof payload.title === 'string') {
    mainWin.setTitle(payload.title.slice(0, 140));
  }
});

ipcMain.handle('desktop:open-project', async (event) => {
  if (!isTrustedSender(event)) return { canceled: true, error: 'Untrusted sender' };
  const res = await dialog.showOpenDialog(mainWin, {
    title: 'Open Tween Studio Project',
    properties: ['openFile'],
    filters: [
      { name: 'Tween Studio Projects', extensions: ['tween.json', 'json'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  });
  if (res.canceled || !res.filePaths.length) return { canceled: true };
  const filePath = res.filePaths[0];
  approvedProjectPaths.add(path.resolve(filePath));
  const text = await fs.promises.readFile(filePath, 'utf8');
  return {
    canceled: false,
    filePath,
    fileName: path.basename(filePath),
    text,
  };
});

ipcMain.handle('desktop:write-project', async (event, payload) => {
  const denied = requireTrustedSender(event); if (denied) return denied;
  try {
    if (!payload || typeof payload.filePath !== 'string' || typeof payload.text !== 'string') {
      return { ok: false, error: 'Invalid save payload' };
    }
    if (Buffer.byteLength(payload.text, 'utf8') > MAX_PROJECT_TEXT_BYTES) {
      return { ok: false, error: 'Project file is too large to save' };
    }
    const resolvedPath = path.resolve(payload.filePath);
    if (!approvedProjectPaths.has(resolvedPath)) {
      return { ok: false, error: 'Save path was not approved through a file dialog. Use Save As.' };
    }
    await fs.promises.writeFile(resolvedPath, payload.text, 'utf8');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Failed to write file' };
  }
});

ipcMain.handle('desktop:save-project-as', async (event, payload) => {
  const denied = requireTrustedSender(event); if (denied) return denied;
  try {
    const suggestedName = safeSuggestedName(payload?.suggestedName, 'animation.tween.json');
    const text = typeof payload?.text === 'string' ? payload.text : '';
    if (Buffer.byteLength(text, 'utf8') > MAX_PROJECT_TEXT_BYTES) {
      return { ok: false, error: 'Project file is too large to save' };
    }
    const res = await dialog.showSaveDialog(mainWin, {
      title: 'Save Tween Studio Project',
      defaultPath: suggestedName,
      filters: [{ name: 'Tween Studio Project', extensions: ['tween.json', 'json'] }],
    });
    if (res.canceled || !res.filePath) return { canceled: true };
    approvedProjectPaths.add(path.resolve(res.filePath));
    await fs.promises.writeFile(res.filePath, text, 'utf8');
    return {
      canceled: false,
      ok: true,
      filePath: res.filePath,
      fileName: path.basename(res.filePath),
    };
  } catch (err) {
    return { ok: false, error: err?.message || 'Failed to save file' };
  }
});

ipcMain.handle('desktop:save-export', async (event, payload) => {
  const denied = requireTrustedSender(event); if (denied) return denied;
  try {
    const suggestedName = safeSuggestedName(payload?.suggestedName, 'export.bin');
    const bytes = payload?.bytes;
    if (!(bytes instanceof Uint8Array || Buffer.isBuffer(bytes))) {
      return { ok: false, error: 'Invalid binary payload' };
    }
    if (bytes.byteLength > MAX_EXPORT_BYTES) {
      return { ok: false, error: 'Export file is too large' };
    }
    const filters = Array.isArray(payload?.filters) ? payload.filters : undefined;
    const res = await dialog.showSaveDialog(mainWin, {
      title: 'Export File',
      defaultPath: suggestedName,
      filters,
    });
    if (res.canceled || !res.filePath) return { canceled: true };
    await fs.promises.writeFile(res.filePath, Buffer.from(bytes));
    return { canceled: false, ok: true, filePath: res.filePath };
  } catch (err) {
    return { ok: false, error: err?.message || 'Export write failed' };
  }
});

ipcMain.handle('desktop:transcode-mp4', async (event, payload) => {
  const denied = requireTrustedSender(event); if (denied) return denied;
  if (!ffmpegPath || !fs.existsSync(ffmpegPath)) {
    return { ok: false, error: 'FFmpeg binary not bundled' };
  }
  const webmBytes = payload?.webmBytes;
  if (!(webmBytes instanceof Uint8Array || Buffer.isBuffer(webmBytes))) {
    return { ok: false, error: 'Invalid video data' };
  }
  if (webmBytes.byteLength > MAX_EXPORT_BYTES) {
    return { ok: false, error: 'Video file is too large' };
  }
  const suggestedName = safeSuggestedName(payload?.suggestedName, 'animation.mp4');
  const res = await dialog.showSaveDialog(mainWin, {
    title: 'Save MP4 Video',
    defaultPath: suggestedName,
    filters: [{ name: 'MP4 Video (H.264)', extensions: ['mp4'] }],
  });
  if (res.canceled || !res.filePath) return { canceled: true };

  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'tween-mp4-'));
  const inPath = path.join(tmpDir, 'input.webm');
  const outPath = res.filePath;
  try {
    await fs.promises.writeFile(inPath, Buffer.from(webmBytes));
    await new Promise((resolve, reject) => {
      execFile(
        ffmpegPath,
        [
          '-y',
          '-i',
          inPath,
          '-c:v',
          'libx264',
          '-pix_fmt',
          'yuv420p',
          '-preset',
          'medium',
          '-crf',
          '18',
          '-c:a',
          'aac',
          '-b:a',
          '192k',
          '-movflags',
          '+faststart',
          outPath,
        ],
        { windowsHide: true },
        (err) => (err ? reject(err) : resolve()),
      );
    });
    return { canceled: false, ok: true, filePath: outPath };
  } catch (err) {
    return { ok: false, error: err?.message || 'FFmpeg encoding failed' };
  } finally {
    await fs.promises.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
