const { ipcRenderer } = require("electron");

// Expose IPC ke renderer
window.electronAPI = {
  captureScreenshot: (region) => ipcRenderer.invoke("capture-screenshot", region),
  setSession: (data) => ipcRenderer.send("set-session", data),
  getConfig: () => ipcRenderer.invoke("get-config"),
  minimizeWindow: () => ipcRenderer.send("minimize-window"),
  closeWindow: () => ipcRenderer.send("close-window"),
};
