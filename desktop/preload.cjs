const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desktop", {
  login: (url) => ipcRenderer.invoke("login", url),
  print: () => ipcRenderer.invoke("print"),
  update: (action) => ipcRenderer.invoke("update", action),
});
