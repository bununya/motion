const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desktop", {
  login: (url) => ipcRenderer.invoke("login", url),
  reloadSession: () => ipcRenderer.invoke("reload-session"),
  print: () => ipcRenderer.invoke("print"),
  update: (action) => ipcRenderer.invoke("update", action),
});
