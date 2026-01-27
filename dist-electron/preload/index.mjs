import { contextBridge, ipcRenderer } from "electron";
let barChangeCallback = null;
let errorCallback = null;
let closedCallback = null;
let playbackCompleteCallback = null;
let sttInterimCallback = null;
let sttFinalCallback = null;
let sttReadyCallback = null;
let sttRecordingCallback = null;
let sttStoppedCallback = null;
let sttErrorCallback = null;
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
   * Send a test note to verify MIDI connection
   * @param args.note - MIDI note number (default 36 = C3, use 26 for D1)
   */
  sendTestNote: async (args) => {
    return ipcRenderer.invoke("midi:test-note", args);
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
   * Register callback for playback complete (24 bars finished)
   */
  onPlaybackComplete: (callback) => {
    if (playbackCompleteCallback) {
      ipcRenderer.removeListener("midi:playback-complete", playbackCompleteCallback);
    }
    playbackCompleteCallback = callback;
    ipcRenderer.on("midi:playback-complete", () => {
      callback();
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
    if (playbackCompleteCallback) {
      ipcRenderer.removeListener("midi:playback-complete", playbackCompleteCallback);
      playbackCompleteCallback = null;
    }
  },
  /**
   * Check if running in Electron
   */
  isElectron: true,
  /**
   * Get platform info
   */
  platform: process.platform,
  // ============================================================================
  // NATIVE SPEECH-TO-TEXT API
  // ============================================================================
  /**
   * Check if native STT is available
   */
  checkSTT: async (args) => {
    return ipcRenderer.invoke("stt:check", args);
  },
  /**
   * Start native STT listening
   */
  startSTT: async (args) => {
    return ipcRenderer.invoke("stt:start", args);
  },
  /**
   * Stop native STT listening
   */
  stopSTT: async () => {
    return ipcRenderer.invoke("stt:stop");
  },
  /**
   * Check if STT process is running
   */
  isSTTRunning: async () => {
    return ipcRenderer.invoke("stt:is-running");
  },
  /**
   * Register callback for interim transcripts
   */
  onSTTInterim: (callback) => {
    if (sttInterimCallback) {
      ipcRenderer.removeListener("stt:interim", sttInterimCallback);
    }
    sttInterimCallback = callback;
    ipcRenderer.on("stt:interim", (_event, data) => {
      callback(data);
    });
  },
  /**
   * Register callback for final transcripts
   */
  onSTTFinal: (callback) => {
    if (sttFinalCallback) {
      ipcRenderer.removeListener("stt:final", sttFinalCallback);
    }
    sttFinalCallback = callback;
    ipcRenderer.on("stt:final", (_event, data) => {
      callback(data);
    });
  },
  /**
   * Register callback for STT ready (model loaded)
   */
  onSTTReady: (callback) => {
    if (sttReadyCallback) {
      ipcRenderer.removeListener("stt:ready", sttReadyCallback);
    }
    sttReadyCallback = callback;
    ipcRenderer.on("stt:ready", () => {
      callback();
    });
  },
  /**
   * Register callback for STT recording started
   */
  onSTTRecording: (callback) => {
    if (sttRecordingCallback) {
      ipcRenderer.removeListener("stt:recording", sttRecordingCallback);
    }
    sttRecordingCallback = callback;
    ipcRenderer.on("stt:recording", () => {
      callback();
    });
  },
  /**
   * Register callback for STT stopped
   */
  onSTTStopped: (callback) => {
    if (sttStoppedCallback) {
      ipcRenderer.removeListener("stt:stopped", sttStoppedCallback);
    }
    sttStoppedCallback = callback;
    ipcRenderer.on("stt:stopped", () => {
      callback();
    });
  },
  /**
   * Register callback for STT errors
   */
  onSTTError: (callback) => {
    if (sttErrorCallback) {
      ipcRenderer.removeListener("stt:error", sttErrorCallback);
    }
    sttErrorCallback = callback;
    ipcRenderer.on("stt:error", (_event, data) => {
      callback(data);
    });
  },
  /**
   * Open System Settings for Speech Recognition permission
   */
  openSTTSettings: async (args) => {
    return ipcRenderer.invoke("stt:open-settings", args);
  },
  /**
   * Pre-warm STT (load Whisper model in background)
   */
  prewarmSTT: async (args) => {
    return ipcRenderer.invoke("stt:prewarm", args);
  },
  /**
   * Remove all STT event listeners
   */
  removeAllSTTListeners: () => {
    if (sttInterimCallback) {
      ipcRenderer.removeListener("stt:interim", sttInterimCallback);
      sttInterimCallback = null;
    }
    if (sttFinalCallback) {
      ipcRenderer.removeListener("stt:final", sttFinalCallback);
      sttFinalCallback = null;
    }
    if (sttReadyCallback) {
      ipcRenderer.removeListener("stt:ready", sttReadyCallback);
      sttReadyCallback = null;
    }
    if (sttRecordingCallback) {
      ipcRenderer.removeListener("stt:recording", sttRecordingCallback);
      sttRecordingCallback = null;
    }
    if (sttStoppedCallback) {
      ipcRenderer.removeListener("stt:stopped", sttStoppedCallback);
      sttStoppedCallback = null;
    }
    if (sttErrorCallback) {
      ipcRenderer.removeListener("stt:error", sttErrorCallback);
      sttErrorCallback = null;
    }
  }
});
