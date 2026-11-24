// The only bridge between the fox's page and the rest of Kin.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kin', {
  click: () => ipcRenderer.send('pet-click'),
  close: () => ipcRenderer.send('close-panel'),
  helper: (kind, typed) => ipcRenderer.send('helper', kind, typed),
  clipSync: (on) => ipcRenderer.send('clip-sync', on),
  hide: () => ipcRenderer.send('hide'),
  copy: (text) => ipcRenderer.send('copy', text),
  link: (code) => ipcRenderer.invoke('link', code),
  ownKey: (key) => ipcRenderer.invoke('own-key', key),
  on: (channel, cb) => {
    if (['bubble', 'panel', 'state'].includes(channel)) ipcRenderer.on(channel, (_e, data) => cb(data));
  },
});
