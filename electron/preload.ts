/**
 * Electron Preload Script
 *
 * This script runs in the renderer process before the web page loads.
 * It exposes a safe API to the renderer via contextBridge.
 *
 * The renderer (React app) can access these methods via window.electronAPI
 */

import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron'

// Types for the API
export interface MidiSpawnArgs {
  pythonPath: string
  controllerPath: string
  midiPaths: [string, string, string]
  bpm?: number
  loop?: boolean
  port?: string
}

export interface MidiBarChange {
  bar: number
  beat: number
}

export interface MidiResult {
  success: boolean
  error?: string
  data?: unknown
}

export interface MidiPortsResult {
  success: boolean
  error?: string
  data?: {
    outputs: string[]
    inputs: string[]
  }
}

// Callback types
type BarChangeCallback = (data: MidiBarChange) => void
type ErrorCallback = (data: { error: string }) => void
type ClosedCallback = (data: { code: number | null }) => void
type PlaybackCompleteCallback = () => void

// STT callback types
type STTTranscriptCallback = (data: { transcript: string }) => void
type STTReadyCallback = () => void
type STTRecordingCallback = () => void
type STTStoppedCallback = () => void
type STTErrorCallback = (data: { error: string }) => void

// Store callbacks for cleanup
let barChangeCallback: BarChangeCallback | null = null
let errorCallback: ErrorCallback | null = null
let closedCallback: ClosedCallback | null = null
let playbackCompleteCallback: PlaybackCompleteCallback | null = null

// STT callbacks
let sttInterimCallback: STTTranscriptCallback | null = null
let sttFinalCallback: STTTranscriptCallback | null = null
let sttReadyCallback: STTReadyCallback | null = null
let sttRecordingCallback: STTRecordingCallback | null = null
let sttStoppedCallback: STTStoppedCallback | null = null
let sttErrorCallback: STTErrorCallback | null = null

// Expose API to renderer
contextBridge.exposeInMainWorld('electronAPI', {
  /**
   * Spawn the Python MIDI controller
   */
  spawnMidi: async (args: MidiSpawnArgs): Promise<MidiResult> => {
    return ipcRenderer.invoke('midi:spawn', args)
  },

  /**
   * Stop the Python MIDI controller
   */
  stopMidi: async (): Promise<MidiResult> => {
    return ipcRenderer.invoke('midi:stop')
  },

  /**
   * Send a command to the running MIDI process
   */
  sendMidiCommand: async (command: string): Promise<MidiResult> => {
    return ipcRenderer.invoke('midi:command', command)
  },

  /**
   * List available MIDI ports
   */
  listMidiPorts: async (args: {
    pythonPath: string
    controllerPath: string
  }): Promise<MidiPortsResult> => {
    return ipcRenderer.invoke('midi:list-ports', args)
  },

  /**
   * Send a test note to verify MIDI connection
   * @param args.note - MIDI note number (default 36 = C3, use 26 for D1)
   */
  sendTestNote: async (args: {
    pythonPath: string
    controllerPath: string
    note?: number
  }): Promise<MidiResult> => {
    return ipcRenderer.invoke('midi:test-note', args)
  },

  /**
   * Check if MIDI process is running
   */
  isMidiRunning: async (): Promise<{ running: boolean }> => {
    return ipcRenderer.invoke('midi:is-running')
  },

  /**
   * Register callback for bar/beat changes
   */
  onBarChange: (callback: BarChangeCallback): void => {
    // Remove previous listener if any
    if (barChangeCallback) {
      ipcRenderer.removeListener('midi:bar-change', barChangeCallback as any)
    }

    barChangeCallback = callback
    ipcRenderer.on('midi:bar-change', (_event: IpcRendererEvent, data: MidiBarChange) => {
      callback(data)
    })
  },

  /**
   * Register callback for errors
   */
  onMidiError: (callback: ErrorCallback): void => {
    if (errorCallback) {
      ipcRenderer.removeListener('midi:error', errorCallback as any)
    }

    errorCallback = callback
    ipcRenderer.on('midi:error', (_event: IpcRendererEvent, data: { error: string }) => {
      callback(data)
    })
  },

  /**
   * Register callback for process closed
   */
  onMidiClosed: (callback: ClosedCallback): void => {
    if (closedCallback) {
      ipcRenderer.removeListener('midi:closed', closedCallback as any)
    }

    closedCallback = callback
    ipcRenderer.on('midi:closed', (_event: IpcRendererEvent, data: { code: number | null }) => {
      callback(data)
    })
  },

  /**
   * Register callback for playback complete (24 bars finished)
   */
  onPlaybackComplete: (callback: PlaybackCompleteCallback): void => {
    if (playbackCompleteCallback) {
      ipcRenderer.removeListener('midi:playback-complete', playbackCompleteCallback as any)
    }

    playbackCompleteCallback = callback
    ipcRenderer.on('midi:playback-complete', () => {
      callback()
    })
  },

  /**
   * Remove all MIDI event listeners
   */
  removeAllMidiListeners: (): void => {
    if (barChangeCallback) {
      ipcRenderer.removeListener('midi:bar-change', barChangeCallback as any)
      barChangeCallback = null
    }
    if (errorCallback) {
      ipcRenderer.removeListener('midi:error', errorCallback as any)
      errorCallback = null
    }
    if (closedCallback) {
      ipcRenderer.removeListener('midi:closed', closedCallback as any)
      closedCallback = null
    }
    if (playbackCompleteCallback) {
      ipcRenderer.removeListener('midi:playback-complete', playbackCompleteCallback as any)
      playbackCompleteCallback = null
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
  checkSTT: async (args: { pythonPath: string; controllerPath: string }): Promise<MidiResult & { available?: boolean }> => {
    return ipcRenderer.invoke('stt:check', args)
  },

  /**
   * Start native STT listening
   */
  startSTT: async (args: { pythonPath: string; controllerPath: string }): Promise<MidiResult> => {
    return ipcRenderer.invoke('stt:start', args)
  },

  /**
   * Stop native STT listening
   */
  stopSTT: async (): Promise<MidiResult> => {
    return ipcRenderer.invoke('stt:stop')
  },

  /**
   * Check if STT process is running
   */
  isSTTRunning: async (): Promise<{ running: boolean }> => {
    return ipcRenderer.invoke('stt:is-running')
  },

  /**
   * Register callback for interim transcripts
   */
  onSTTInterim: (callback: STTTranscriptCallback): void => {
    if (sttInterimCallback) {
      ipcRenderer.removeListener('stt:interim', sttInterimCallback as any)
    }
    sttInterimCallback = callback
    ipcRenderer.on('stt:interim', (_event: IpcRendererEvent, data: { transcript: string }) => {
      callback(data)
    })
  },

  /**
   * Register callback for final transcripts
   */
  onSTTFinal: (callback: STTTranscriptCallback): void => {
    if (sttFinalCallback) {
      ipcRenderer.removeListener('stt:final', sttFinalCallback as any)
    }
    sttFinalCallback = callback
    ipcRenderer.on('stt:final', (_event: IpcRendererEvent, data: { transcript: string }) => {
      callback(data)
    })
  },

  /**
   * Register callback for STT ready (model loaded)
   */
  onSTTReady: (callback: STTReadyCallback): void => {
    if (sttReadyCallback) {
      ipcRenderer.removeListener('stt:ready', sttReadyCallback as any)
    }
    sttReadyCallback = callback
    ipcRenderer.on('stt:ready', () => {
      callback()
    })
  },

  /**
   * Register callback for STT recording started
   */
  onSTTRecording: (callback: STTRecordingCallback): void => {
    if (sttRecordingCallback) {
      ipcRenderer.removeListener('stt:recording', sttRecordingCallback as any)
    }
    sttRecordingCallback = callback
    ipcRenderer.on('stt:recording', () => {
      callback()
    })
  },

  /**
   * Register callback for STT stopped
   */
  onSTTStopped: (callback: STTStoppedCallback): void => {
    if (sttStoppedCallback) {
      ipcRenderer.removeListener('stt:stopped', sttStoppedCallback as any)
    }
    sttStoppedCallback = callback
    ipcRenderer.on('stt:stopped', () => {
      callback()
    })
  },

  /**
   * Register callback for STT errors
   */
  onSTTError: (callback: STTErrorCallback): void => {
    if (sttErrorCallback) {
      ipcRenderer.removeListener('stt:error', sttErrorCallback as any)
    }
    sttErrorCallback = callback
    ipcRenderer.on('stt:error', (_event: IpcRendererEvent, data: { error: string }) => {
      callback(data)
    })
  },

  /**
   * Open System Settings for Speech Recognition permission
   */
  openSTTSettings: async (args: { pythonPath: string; controllerPath: string }): Promise<MidiResult> => {
    return ipcRenderer.invoke('stt:open-settings', args)
  },

  /**
   * Pre-warm STT (load Whisper model in background)
   */
  prewarmSTT: async (args: { pythonPath: string; controllerPath: string }): Promise<MidiResult> => {
    return ipcRenderer.invoke('stt:prewarm', args)
  },

  /**
   * Remove all STT event listeners
   */
  removeAllSTTListeners: (): void => {
    if (sttInterimCallback) {
      ipcRenderer.removeListener('stt:interim', sttInterimCallback as any)
      sttInterimCallback = null
    }
    if (sttFinalCallback) {
      ipcRenderer.removeListener('stt:final', sttFinalCallback as any)
      sttFinalCallback = null
    }
    if (sttReadyCallback) {
      ipcRenderer.removeListener('stt:ready', sttReadyCallback as any)
      sttReadyCallback = null
    }
    if (sttRecordingCallback) {
      ipcRenderer.removeListener('stt:recording', sttRecordingCallback as any)
      sttRecordingCallback = null
    }
    if (sttStoppedCallback) {
      ipcRenderer.removeListener('stt:stopped', sttStoppedCallback as any)
      sttStoppedCallback = null
    }
    if (sttErrorCallback) {
      ipcRenderer.removeListener('stt:error', sttErrorCallback as any)
      sttErrorCallback = null
    }
  },
})

// Type declaration for window.electronAPI
declare global {
  interface Window {
    electronAPI?: {
      // MIDI API
      spawnMidi: (args: MidiSpawnArgs) => Promise<MidiResult>
      stopMidi: () => Promise<MidiResult>
      sendMidiCommand: (command: string) => Promise<MidiResult>
      listMidiPorts: (args: { pythonPath: string; controllerPath: string }) => Promise<MidiPortsResult>
      sendTestNote: (args: { pythonPath: string; controllerPath: string; note?: number }) => Promise<MidiResult>
      isMidiRunning: () => Promise<{ running: boolean }>
      onBarChange: (callback: BarChangeCallback) => void
      onMidiError: (callback: ErrorCallback) => void
      onMidiClosed: (callback: ClosedCallback) => void
      onPlaybackComplete: (callback: () => void) => void
      removeAllMidiListeners: () => void
      // STT API
      checkSTT: (args: { pythonPath: string; controllerPath: string }) => Promise<MidiResult & { available?: boolean }>
      startSTT: (args: { pythonPath: string; controllerPath: string }) => Promise<MidiResult>
      stopSTT: () => Promise<MidiResult>
      isSTTRunning: () => Promise<{ running: boolean }>
      onSTTInterim: (callback: STTTranscriptCallback) => void
      onSTTFinal: (callback: STTTranscriptCallback) => void
      onSTTReady: (callback: STTReadyCallback) => void
      onSTTRecording: (callback: STTRecordingCallback) => void
      onSTTStopped: (callback: STTStoppedCallback) => void
      onSTTError: (callback: STTErrorCallback) => void
      openSTTSettings: (args: { pythonPath: string; controllerPath: string }) => Promise<MidiResult>
      prewarmSTT: (args: { pythonPath: string; controllerPath: string }) => Promise<MidiResult>
      removeAllSTTListeners: () => void
      // Platform info
      isElectron: true
      platform: NodeJS.Platform
    }
  }
}
