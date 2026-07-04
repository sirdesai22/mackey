"use strict";
const electron = require("electron");
const ipcChannels = require("./ipc-channels.js");
const electronAPI = {
  onStatusChange: (callback) => {
    const handler = (_, status) => callback(status);
    electron.ipcRenderer.on("status-change", handler);
    return () => electron.ipcRenderer.removeListener("status-change", handler);
  },
  getStatus: () => electron.ipcRenderer.invoke(ipcChannels.IPC.STATUS_GET),
  getSettings: () => electron.ipcRenderer.invoke(ipcChannels.IPC.SETTINGS_GET),
  updateSettings: (partial) => electron.ipcRenderer.invoke(ipcChannels.IPC.SETTINGS_UPDATE, partial),
  setMasterPassword: (password) => electron.ipcRenderer.invoke(ipcChannels.IPC.SETTINGS_SET_MASTER_PASSWORD, password),
  hasMasterPassword: () => electron.ipcRenderer.invoke(ipcChannels.IPC.SETTINGS_HAS_MASTER_PASSWORD),
  testTURNServer: (config) => electron.ipcRenderer.invoke(ipcChannels.IPC.SETTINGS_TEST_TURN, config),
  getHostCode: () => electron.ipcRenderer.invoke(ipcChannels.IPC.HOST_GET_CODE),
  resetHostCode: () => electron.ipcRenderer.invoke(ipcChannels.IPC.HOST_RESET_CODE),
  isSetupComplete: () => electron.ipcRenderer.invoke(ipcChannels.IPC.HOST_IS_SETUP_COMPLETE),
  completeSetup: (payload) => electron.ipcRenderer.invoke(ipcChannels.IPC.HOST_COMPLETE_SETUP, payload),
  disconnect: () => electron.ipcRenderer.invoke(ipcChannels.IPC.SESSION_DISCONNECT),
  onNavigate: (callback) => {
    const handler = (_, p) => callback(p);
    electron.ipcRenderer.on("navigate", handler);
    return () => electron.ipcRenderer.removeListener("navigate", handler);
  }
};
electron.contextBridge.exposeInMainWorld("electronAPI", electronAPI);
//# sourceMappingURL=preload.js.map
