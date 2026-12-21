const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('launcher', {
  status: () => ipcRenderer.invoke('launcher:status'),
  update: manifest => ipcRenderer.invoke('launcher:update', manifest),
  play: () => ipcRenderer.invoke('launcher:play'),
  onProgress: cb => ipcRenderer.on('launcher:progress', (_e, p) => cb(p))
});
