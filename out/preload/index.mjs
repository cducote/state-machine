import { contextBridge, ipcRenderer } from "electron";
let barChangeCallback = null;
let errorCallback = null;
let closedCallback = null;
contextBridge.exposeInMainWorld("electronAPI", {
  /**
   * Spawn the Python MIDI controller
   */
  spawnMidi: async (args) => {
    return ipcRenderer.invoke("midi:spawn", args);
  },
  /**
   * Stop the Python MIDI controller
   */
  stopMidi: async () => {
    return ipcRenderer.invoke("midi:stop");
  },
  /**
   * Send a command to the running MIDI process
   */
  sendMidiCommand: async (command) => {
    return ipcRenderer.invoke("midi:command", command);
  },
  /**
   * List available MIDI ports
   */
  listMidiPorts: async (args) => {
    return ipcRenderer.invoke("midi:list-ports", args);
  },
  /**
   * Check if MIDI process is running
   */
  isMidiRunning: async () => {
    return ipcRenderer.invoke("midi:is-running");
  },
  /**
   * Register callback for bar/beat changes
   */
  onBarChange: (callback) => {
    if (barChangeCallback) {
      ipcRenderer.removeListener("midi:bar-change", barChangeCallback);
    }
    barChangeCallback = callback;
    ipcRenderer.on("midi:bar-change", (_event, data) => {
      callback(data);
    });
  },
  /**
   * Register callback for errors
   */
  onMidiError: (callback) => {
    if (errorCallback) {
      ipcRenderer.removeListener("midi:error", errorCallback);
    }
    errorCallback = callback;
    ipcRenderer.on("midi:error", (_event, data) => {
      callback(data);
    });
  },
  /**
   * Register callback for process closed
   */
  onMidiClosed: (callback) => {
    if (closedCallback) {
      ipcRenderer.removeListener("midi:closed", closedCallback);
    }
    closedCallback = callback;
    ipcRenderer.on("midi:closed", (_event, data) => {
      callback(data);
    });
  },
  /**
   * Remove all MIDI event listeners
   */
  removeAllMidiListeners: () => {
    if (barChangeCallback) {
      ipcRenderer.removeListener("midi:bar-change", barChangeCallback);
      barChangeCallback = null;
    }
    if (errorCallback) {
      ipcRenderer.removeListener("midi:error", errorCallback);
      errorCallback = null;
    }
    if (closedCallback) {
      ipcRenderer.removeListener("midi:closed", closedCallback);
      closedCallback = null;
    }
  },
  /**
   * Check if running in Electron
   */
  isElectron: true,
  /**
   * Get platform info
   */
  platform: process.platform
});
