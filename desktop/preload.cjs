const { contextBridge, ipcRenderer } = require('electron');

const ALLOWED_MENU_ACTIONS = new Set([
  'new',
  'open',
  'save',
  'save-as',
  'export-png',
  'export-gif',
  'export-mp4',
  'export-zip',
  'undo',
  'redo',
  'play-toggle',
  'shortcuts',
  'help',
]);

contextBridge.exposeInMainWorld('tweenDesktop', {
  platform: process.platform,
  isElectron: true,
  hasFfmpeg: Boolean(ipcRenderer.sendSync('desktop:has-ffmpeg')),
  openProjectFile: () => ipcRenderer.invoke('desktop:open-project'),
  writeProjectFile: (filePath, text) => ipcRenderer.invoke('desktop:write-project', { filePath, text }),
  saveProjectFileAs: (suggestedName, text) => ipcRenderer.invoke('desktop:save-project-as', { suggestedName, text }),
  saveExportFile: (suggestedName, bytes, filters) =>
    ipcRenderer.invoke('desktop:save-export', { suggestedName, bytes, filters }),
  transcodeMp4: (webmBytes, suggestedName) =>
    ipcRenderer.invoke('desktop:transcode-mp4', { webmBytes, suggestedName }),
  setTitle: (title, dirty) => ipcRenderer.send('desktop:set-title', { title: String(title || 'Tween Studio'), dirty: Boolean(dirty) }),
  getLiveSyncUrl: () => ipcRenderer.invoke('desktop:get-live-sync'),
  setLiveSyncUrl: (url) => ipcRenderer.invoke('desktop:set-live-sync', String(url || '')),
  reloadApp: () => ipcRenderer.invoke('desktop:reload-app'),
  onMenuAction: (cb) => {
    if (typeof cb !== 'function') return () => {};
    const listener = (_event, action) => {
      if (typeof action === 'string' && ALLOWED_MENU_ACTIONS.has(action)) {
        cb(action);
      }
    };
    ipcRenderer.on('desktop:menu-action', listener);
    return () => ipcRenderer.removeListener('desktop:menu-action', listener);
  },
});
