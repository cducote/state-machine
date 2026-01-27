/**
 * Virtual MIDI Adapter - Bridge to Python virtual_midi_controller.py
 *
 * This adapter controls MIDI playback via a Python script that uses the mido library
 * to send MIDI events through any DAW's Virtual In port.
 *
 * IMPORTANT: This adapter requires a Node.js environment (Electron) to spawn Python
 * subprocesses. When running in a browser, it operates in "simulation mode" and
 * simulates bar progression without actual MIDI output.
 *
 * Features:
 * - Environment detection (Node.js vs Browser)
 * - Subprocess management for Python controller
 * - Real-time bar/beat tracking via stdout parsing
 * - Simulation mode for browser development
 * - BPM adjustment during playback
 * - Pack-agnostic note remapping (IOF, EZdrummer, GM)
 */

import { getPackMidiMapping, getActiveKit } from '../utils/kitStorage';
import { getPluginById } from '../database/drumKits';

// ============================================================================
// ELECTRON API TYPE DECLARATIONS
// ============================================================================

interface MidiSpawnArgs {
  pythonPath: string;
  controllerPath: string;
  midiPaths: [string, string, string];
  bpm?: number;
  loop?: boolean;
  port?: string;
  remap?: string; // Note remap preset: 'iof_to_ez', 'ez_to_iof', etc.
}

interface MidiResult {
  success: boolean;
  error?: string;
  data?: unknown;
}

interface MidiPortsResult {
  success: boolean;
  error?: string;
  data?: {
    outputs: string[];
    inputs: string[];
  };
}

interface MidiBarChange {
  bar: number;
  beat: number;
}

interface ElectronAPI {
  // MIDI methods
  spawnMidi: (args: MidiSpawnArgs) => Promise<MidiResult>;
  stopMidi: () => Promise<MidiResult>;
  sendMidiCommand: (command: string) => Promise<MidiResult>;
  listMidiPorts: (args: { pythonPath: string; controllerPath: string }) => Promise<MidiPortsResult>;
  sendTestNote: (args: { pythonPath: string; controllerPath: string; note?: number }) => Promise<MidiResult>;
  isMidiRunning: () => Promise<{ running: boolean }>;
  onBarChange: (callback: (data: MidiBarChange) => void) => void;
  onMidiError: (callback: (data: { error: string }) => void) => void;
  onMidiClosed: (callback: (data: { code: number | null }) => void) => void;
  onPlaybackComplete: (callback: () => void) => void;
  removeAllMidiListeners: () => void;
  isElectron: true;
  platform: NodeJS.Platform;

  // STT methods
  checkSTT: (args: { pythonPath: string; controllerPath: string }) => Promise<MidiResult & { available?: boolean }>;
  startSTT: (args: { pythonPath: string; controllerPath: string }) => Promise<MidiResult>;
  stopSTT: () => Promise<MidiResult>;
  isSTTRunning: () => Promise<{ running: boolean }>;
  onSTTInterim: (callback: (data: { transcript: string }) => void) => void;
  onSTTFinal: (callback: (data: { transcript: string }) => void) => void;
  onSTTReady: (callback: () => void) => void;
  onSTTRecording: (callback: () => void) => void;
  onSTTStopped: (callback: () => void) => void;
  onSTTError: (callback: (data: { error: string }) => void) => void;
  openSTTSettings: (args: { pythonPath: string; controllerPath: string }) => Promise<MidiResult>;
  prewarmSTT?: (args: { pythonPath: string; controllerPath: string }) => Promise<MidiResult>;
  removeAllSTTListeners: () => void;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

// ============================================================================
// TYPES
// ============================================================================

export interface VirtualMidiConfig {
  pythonPath: string;
  controllerPath: string;
  midiOutputPort?: string;
  simulationMode: boolean;
  defaultBpm: number;
  noteRemap?: string; // Active note remap preset: 'iof_to_ez', 'ez_to_iof', etc.
}

export interface VirtualMidiState {
  isConnected: boolean;
  isPlaying: boolean;
  currentBar: number;
  currentBeat: number;
  bpm: number;
  loadedGrooves: {
    A: string | null;
    B: string | null;
    C: string | null;
  };
}

export interface BarChangeCallback {
  (bar: number, beat: number): void;
}

export interface MidiPortInfo {
  outputs: string[];
  inputs: string[];
}

// ============================================================================
// ENVIRONMENT DETECTION
// ============================================================================

/**
 * Check if we're running in Electron renderer with IPC available
 */
function isElectronRenderer(): boolean {
  return typeof window !== 'undefined' &&
    window.electronAPI !== undefined &&
    window.electronAPI.isElectron === true;
}

/**
 * Check if we're running in a Node.js environment (Electron main process or Node)
 * vs a browser environment
 */
function isNodeEnvironment(): boolean {
  return typeof process !== 'undefined' &&
    process.versions != null &&
    process.versions.node != null;
}

/**
 * Check if child_process is available (Node.js only)
 */
function canSpawnProcesses(): boolean {
  if (!isNodeEnvironment()) return false;
  try {
    require('child_process');
    return true;
  } catch {
    return false;
  }
}

/**
 * Determine the best execution mode
 * Priority: Electron IPC > Node.js spawn > Simulation
 */
function getExecutionMode(): 'electron' | 'node' | 'simulation' {
  if (isElectronRenderer()) return 'electron';
  if (canSpawnProcesses()) return 'node';
  return 'simulation';
}

// ============================================================================
// CONFIGURATION
// ============================================================================

// Determine execution mode at module load
const executionMode = getExecutionMode();

// Log environment detection at module load
console.log('[VirtualMidiAdapter] Module loading...');
console.log('[VirtualMidiAdapter] isElectronRenderer:', isElectronRenderer());
console.log('[VirtualMidiAdapter] isNodeEnvironment:', isNodeEnvironment());
console.log('[VirtualMidiAdapter] canSpawnProcesses:', canSpawnProcesses());
console.log('[VirtualMidiAdapter] executionMode:', executionMode);

const DEFAULT_CONFIG: VirtualMidiConfig = {
  pythonPath: './_logic-automation/venv/bin/python3',
  controllerPath: './_logic-automation/virtual_midi_controller.py',
  midiOutputPort: undefined, // Auto-detect
  simulationMode: executionMode === 'simulation',
  defaultBpm: 120,
};

console.log('[VirtualMidiAdapter] simulationMode:', DEFAULT_CONFIG.simulationMode);

let config: VirtualMidiConfig = { ...DEFAULT_CONFIG };

// Module-level state
let state: VirtualMidiState = {
  isConnected: false,
  isPlaying: false,
  currentBar: 0,
  currentBeat: 0,
  bpm: 120,
  loadedGrooves: {
    A: null,
    B: null,
    C: null,
  },
};

// Active subprocess reference (Node.js only)
let activeProcess: any = null;
let barChangeCallback: BarChangeCallback | null = null;
let playbackCompleteCallback: (() => void) | null = null;

// Simulation state
let simulationInterval: ReturnType<typeof setInterval> | null = null;

// ============================================================================
// CONFIGURATION API
// ============================================================================

export function setVirtualMidiConfig(newConfig: Partial<VirtualMidiConfig>): void {
  config = { ...config, ...newConfig };
  console.log('[VirtualMidiAdapter] Config updated:', config);
}

export function getVirtualMidiConfig(): VirtualMidiConfig {
  return { ...config };
}

export function isSimulationMode(): boolean {
  return config.simulationMode;
}

// ============================================================================
// STATE API
// ============================================================================

export function getState(): VirtualMidiState {
  return { ...state };
}

// ============================================================================
// SIMULATION MODE
// ============================================================================

/**
 * Start simulated playback
 */
function simulatedStart(
  options: { loop?: boolean; bpm?: number; totalBars?: number },
  onBarChange?: BarChangeCallback
): void {
  const bpm = options.bpm || state.bpm;
  const totalBars = options.totalBars || 24;

  state.isPlaying = true;
  state.bpm = bpm;
  state.currentBar = 1;
  state.currentBeat = 1;

  console.log(`[VirtualMidiAdapter:SIM] Starting playback at ${bpm} BPM`);

  let currentBeat = 1;
  const msPerBeatValue = 60000 / bpm;

  // Emit bar changes at beat boundaries
  simulationInterval = setInterval(() => {
    currentBeat++;

    if (currentBeat > 4) {
      currentBeat = 1;
      state.currentBar++;
      state.currentBeat = currentBeat;

      console.log(`[VirtualMidiAdapter:SIM] Bar ${state.currentBar}, Beat ${state.currentBeat}`);

      if (onBarChange) {
        onBarChange(state.currentBar, state.currentBeat);
      }

      // Stop at end if not looping
      if (!options.loop && state.currentBar >= totalBars) {
        simulatedStop();
      }

      // Loop back to bar 1 if looping
      if (options.loop && state.currentBar > totalBars) {
        state.currentBar = 1;
        console.log('[VirtualMidiAdapter:SIM] Looping back to bar 1');
      }
    } else {
      state.currentBeat = currentBeat;
    }
  }, msPerBeatValue);
}

/**
 * Stop simulated playback
 */
function simulatedStop(): void {
  if (simulationInterval) {
    clearInterval(simulationInterval);
    simulationInterval = null;
  }
  state.isPlaying = false;
  console.log('[VirtualMidiAdapter:SIM] Playback stopped');
}

/**
 * Simulate loading grooves
 */
async function simulatedLoadGrooves(
  pathA: string,
  pathB: string,
  pathC: string
): Promise<boolean> {
  console.log('[VirtualMidiAdapter:SIM] Loading grooves:', { pathA, pathB, pathC });

  // Simulate loading delay
  await new Promise(resolve => setTimeout(resolve, 500));

  state.loadedGrooves = { A: pathA, B: pathB, C: pathC };
  state.isConnected = true;

  console.log('[VirtualMidiAdapter:SIM] Grooves loaded');
  return true;
}

/**
 * Simulate listing MIDI ports
 */
async function simulatedListPorts(): Promise<MidiPortInfo> {
  return {
    outputs: ['Simulated MIDI Out 1', 'Simulated MIDI Out 2'],
    inputs: ['Simulated MIDI In 1'],
  };
}

// ============================================================================
// ELECTRON IPC EXECUTION
// ============================================================================

/**
 * List MIDI ports via Electron IPC
 */
async function electronListPorts(): Promise<MidiPortInfo> {
  if (!window.electronAPI) {
    console.error('[VirtualMidiAdapter] Electron API not available');
    return { outputs: [], inputs: [] };
  }

  const result = await window.electronAPI.listMidiPorts({
    pythonPath: config.pythonPath,
    controllerPath: config.controllerPath,
  });

  if (result.success && result.data) {
    return {
      outputs: result.data.outputs || [],
      inputs: result.data.inputs || [],
    };
  }

  console.error('[VirtualMidiAdapter] Failed to list ports:', result.error);
  return { outputs: [], inputs: [] };
}

/**
 * Load grooves via Electron (just stores paths, actual loading happens on start)
 */
async function electronLoadGrooves(
  pathA: string,
  pathB: string,
  pathC: string
): Promise<boolean> {
  // In Electron, we just store the paths - the main process will load them on start
  state.loadedGrooves = { A: pathA, B: pathB, C: pathC };
  state.isConnected = true;
  console.log('[VirtualMidiAdapter:Electron] Grooves ready:', state.loadedGrooves);
  return true;
}

/**
 * Start playback via Electron IPC
 */
async function electronStart(
  options: { loop?: boolean; bpm?: number },
  onBarChange?: BarChangeCallback
): Promise<void> {
  console.log('[VirtualMidiAdapter:Electron] electronStart() called with:', {
    options,
    loadedGrooves: state.loadedGrooves,
    config: {
      pythonPath: config.pythonPath,
      controllerPath: config.controllerPath,
      midiOutputPort: config.midiOutputPort,
    },
  });

  if (!window.electronAPI) {
    console.error('[VirtualMidiAdapter] Electron API not available');
    return;
  }

  console.log('[VirtualMidiAdapter:Electron] window.electronAPI available, setting up IPC...');

  // Set up bar change listener
  if (onBarChange) {
    barChangeCallback = onBarChange;
    window.electronAPI.onBarChange((data) => {
      if (data.bar !== state.currentBar) {
        state.currentBar = data.bar;
        state.currentBeat = data.beat;
        console.log(`[VirtualMidiAdapter:Electron] Bar ${data.bar}, Beat ${data.beat}`);
        if (barChangeCallback) {
          barChangeCallback(data.bar, data.beat);
        }
      }
    });
  }

  // Set up error listener
  window.electronAPI.onMidiError((data) => {
    console.error('[VirtualMidiAdapter:Electron] MIDI error:', data.error);
  });

  // Set up closed listener
  window.electronAPI.onMidiClosed((data) => {
    console.log(`[VirtualMidiAdapter:Electron] MIDI process closed with code ${data.code}`);
    state.isPlaying = false;
  });

  // Set up playback complete listener (24 bars finished)
  window.electronAPI.onPlaybackComplete(() => {
    console.log('[VirtualMidiAdapter:Electron] Playback complete (24 bars)');
    state.isPlaying = false;
    if (playbackCompleteCallback) {
      playbackCompleteCallback();
    }
  });

  // Spawn the Python process via IPC
  const result = await window.electronAPI.spawnMidi({
    pythonPath: config.pythonPath,
    controllerPath: config.controllerPath,
    midiPaths: [
      state.loadedGrooves.A!,
      state.loadedGrooves.B!,
      state.loadedGrooves.C!,
    ],
    bpm: options.bpm,
    loop: options.loop,
    port: config.midiOutputPort,
    remap: config.noteRemap, // Pass note remapping preset
  });

  if (result.success) {
    state.isPlaying = true;
    state.currentBar = 1;
    state.currentBeat = 1;
    if (options.bpm) {
      state.bpm = options.bpm;
    }
    console.log('[VirtualMidiAdapter:Electron] Playback started');
  } else {
    console.error('[VirtualMidiAdapter:Electron] Failed to start:', result.error);
  }
}

/**
 * Stop playback via Electron IPC
 */
async function electronStop(): Promise<void> {
  if (!window.electronAPI) {
    console.error('[VirtualMidiAdapter] Electron API not available');
    return;
  }

  const result = await window.electronAPI.stopMidi();
  if (result.success) {
    console.log('[VirtualMidiAdapter:Electron] Playback stopped');
  } else {
    console.error('[VirtualMidiAdapter:Electron] Failed to stop:', result.error);
  }

  // Clean up listeners
  window.electronAPI.removeAllMidiListeners();
  barChangeCallback = null;
  state.isPlaying = false;
}

/**
 * Set BPM via Electron IPC
 */
async function electronSetBpm(bpm: number): Promise<void> {
  if (!window.electronAPI) {
    console.error('[VirtualMidiAdapter] Electron API not available');
    state.bpm = bpm;
    return;
  }

  const result = await window.electronAPI.sendMidiCommand(`bpm ${bpm}`);
  if (result.success) {
    state.bpm = bpm;
    console.log(`[VirtualMidiAdapter:Electron] BPM set to ${bpm}`);
  } else {
    console.error('[VirtualMidiAdapter:Electron] Failed to set BPM:', result.error);
  }
}

// ============================================================================
// NODE.JS SUBPROCESS EXECUTION
// ============================================================================

/**
 * List available MIDI ports (one-shot command)
 */
async function nodeListPorts(): Promise<MidiPortInfo> {
  const { spawn } = require('child_process');

  return new Promise((resolve, reject) => {
    const proc = spawn(config.pythonPath, [
      config.controllerPath,
      'list_ports',
      '--json',
    ]);

    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (data: Buffer) => {
      stdout += data.toString();
    });

    proc.stderr.on('data', (data: Buffer) => {
      stderr += data.toString();
    });

    proc.on('close', (code: number | null) => {
      if (code === 0) {
        try {
          const result = JSON.parse(stdout);
          resolve({
            outputs: result.outputs || [],
            inputs: result.inputs || [],
          });
        } catch {
          resolve({ outputs: [], inputs: [] });
        }
      } else {
        console.error('[VirtualMidiAdapter] list_ports error:', stderr);
        reject(new Error(stderr || `Process exited with code ${code}`));
      }
    });

    proc.on('error', (err: Error) => {
      reject(err);
    });
  });
}

/**
 * Start playback with bar tracking via subprocess
 */
function nodeStart(
  options: { loop?: boolean; bpm?: number },
  onBarChange?: BarChangeCallback
): void {
  if (activeProcess) {
    console.warn('[VirtualMidiAdapter] Already playing, stopping first');
    nodeStop();
  }

  const { spawn } = require('child_process');

  const args = [
    config.controllerPath,
    'start',
  ];

  // Add MIDI paths
  if (state.loadedGrooves.A) {
    args.push('--midi-a', state.loadedGrooves.A);
  }
  if (state.loadedGrooves.B) {
    args.push('--midi-b', state.loadedGrooves.B);
  }
  if (state.loadedGrooves.C) {
    args.push('--midi-c', state.loadedGrooves.C);
  }

  // Add BPM
  if (options.bpm) {
    args.push('--bpm', String(options.bpm));
    state.bpm = options.bpm;
  }

  // Add loop flag
  if (options.loop) {
    args.push('--loop');
  }

  // Add port if specified
  if (config.midiOutputPort) {
    args.push('--port', config.midiOutputPort);
  }

  console.log('[VirtualMidiAdapter] Starting:', config.pythonPath, args.join(' '));

  activeProcess = spawn(config.pythonPath, args, {
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  barChangeCallback = onBarChange || null;
  state.isPlaying = true;
  state.currentBar = 1;
  state.currentBeat = 1;

  // Parse stdout for bar/beat tracking
  // Pattern: "Bar X, Beat Y" or "\rBar X, Beat Y"
  activeProcess.stdout.on('data', (data: Buffer) => {
    const output = data.toString();

    // Match "Bar X, Beat Y" pattern
    const match = output.match(/Bar\s+(\d+),\s*Beat\s+(\d+)/i);
    if (match) {
      const bar = parseInt(match[1], 10);
      const beat = parseInt(match[2], 10);

      // Only emit on bar change
      if (bar !== state.currentBar) {
        state.currentBar = bar;
        state.currentBeat = beat;

        console.log(`[VirtualMidiAdapter] Bar ${bar}, Beat ${beat}`);

        if (barChangeCallback) {
          barChangeCallback(bar, beat);
        }
      }
    }

    // Check for completion message
    if (output.includes('Completed 24 bars')) {
      console.log('[VirtualMidiAdapter] Playback completed');
      state.isPlaying = false;
    }
  });

  activeProcess.stderr.on('data', (data: Buffer) => {
    console.error('[VirtualMidiAdapter] stderr:', data.toString());
  });

  activeProcess.on('close', (code: number | null) => {
    console.log(`[VirtualMidiAdapter] Process exited with code ${code}`);
    state.isPlaying = false;
    activeProcess = null;
  });

  activeProcess.on('error', (err: Error) => {
    console.error('[VirtualMidiAdapter] Process error:', err);
    state.isPlaying = false;
    activeProcess = null;
  });
}

/**
 * Stop playback by sending 'stop' command to subprocess
 */
function nodeStop(): void {
  if (!activeProcess) {
    console.log('[VirtualMidiAdapter] No active process to stop');
    return;
  }

  console.log('[VirtualMidiAdapter] Sending stop command');

  try {
    // Send 'stop' command to stdin
    activeProcess.stdin.write('stop\n');

    // Give it a moment to clean up, then force kill if needed
    setTimeout(() => {
      if (activeProcess) {
        console.log('[VirtualMidiAdapter] Force killing process');
        activeProcess.kill('SIGTERM');
        activeProcess = null;
      }
    }, 500);
  } catch (err) {
    console.error('[VirtualMidiAdapter] Error stopping:', err);
    if (activeProcess) {
      activeProcess.kill('SIGTERM');
      activeProcess = null;
    }
  }

  state.isPlaying = false;
  barChangeCallback = null;
}

/**
 * Set BPM during playback
 */
function nodeSetBpm(bpm: number): void {
  if (!activeProcess) {
    console.warn('[VirtualMidiAdapter] No active process, cannot set BPM');
    state.bpm = bpm; // Store for next playback
    return;
  }

  console.log(`[VirtualMidiAdapter] Setting BPM to ${bpm}`);

  try {
    activeProcess.stdin.write(`bpm ${bpm}\n`);
    state.bpm = bpm;
  } catch (err) {
    console.error('[VirtualMidiAdapter] Error setting BPM:', err);
  }
}

/**
 * Load grooves by storing paths (actual loading happens on start)
 */
async function nodeLoadGrooves(
  pathA: string,
  pathB: string,
  pathC: string
): Promise<boolean> {
  // Verify paths exist (basic check)
  const fs = require('fs');

  for (const [label, path] of [['A', pathA], ['B', pathB], ['C', pathC]] as const) {
    if (!fs.existsSync(path)) {
      console.error(`[VirtualMidiAdapter] MIDI file not found for groove ${label}: ${path}`);
      return false;
    }
  }

  state.loadedGrooves = { A: pathA, B: pathB, C: pathC };
  state.isConnected = true;

  console.log('[VirtualMidiAdapter] Grooves ready:', state.loadedGrooves);
  return true;
}

// ============================================================================
// HIGH-LEVEL API (Unified)
// ============================================================================

/**
 * Connect to the Virtual MIDI system
 * - Simulation mode: just sets the connected flag
 * - Electron mode: verifies IPC is available
 * - Node mode: verifies the Python script exists
 */
export async function connect(): Promise<boolean> {
  console.log('[VirtualMidiAdapter] connect() called');
  console.log('[VirtualMidiAdapter] executionMode:', executionMode);

  if (executionMode === 'simulation') {
    state.isConnected = true;
    console.log('[VirtualMidiAdapter:SIM] Connected (simulation mode)');
    return true;
  }

  if (executionMode === 'electron') {
    if (!window.electronAPI) {
      console.error('[VirtualMidiAdapter] Electron API not available');
      return false;
    }
    state.isConnected = true;
    console.log('[VirtualMidiAdapter:Electron] Connected');
    return true;
  }

  // Node.js mode - verify Python script exists
  const fs = require('fs');
  if (!fs.existsSync(config.controllerPath)) {
    console.error(`[VirtualMidiAdapter] Controller script not found: ${config.controllerPath}`);
    return false;
  }

  state.isConnected = true;
  console.log('[VirtualMidiAdapter:Node] Connected');
  return true;
}

/**
 * Disconnect from the Virtual MIDI system
 */
export async function disconnect(): Promise<void> {
  await stop();
  state.isConnected = false;
  state.loadedGrooves = { A: null, B: null, C: null };
  console.log('[VirtualMidiAdapter] Disconnected');
}

/**
 * List available MIDI ports
 */
export async function listMidiPorts(): Promise<MidiPortInfo> {
  if (executionMode === 'simulation') {
    return simulatedListPorts();
  }
  if (executionMode === 'electron') {
    return electronListPorts();
  }
  return nodeListPorts();
}

/**
 * Send a test note to verify MIDI connection
 * @param note - MIDI note number (default 36 = C3, use 26 for D1)
 */
export async function sendTestNote(note: number = 36): Promise<boolean> {
  console.log('[VirtualMidiAdapter] sendTestNote() called, mode:', executionMode, 'note:', note);

  if (executionMode === 'simulation') {
    console.log('[VirtualMidiAdapter] SIMULATION: Test note sent (note', note, ')');
    return true;
  }

  if (executionMode === 'electron') {
    if (!window.electronAPI) {
      console.error('[VirtualMidiAdapter] Electron API not available');
      return false;
    }

    const result = await window.electronAPI.sendTestNote({
      pythonPath: config.pythonPath,
      controllerPath: config.controllerPath,
      note,
    });

    if (result.success) {
      console.log('[VirtualMidiAdapter] Test note sent successfully (note', note, ')');
      return true;
    } else {
      console.error('[VirtualMidiAdapter] Test note failed:', result.error);
      return false;
    }
  }

  // Node.js mode - spawn the controller with test command
  console.log('[VirtualMidiAdapter] NODE: Test note not implemented');
  return false;
}

/**
 * Load three grooves for playback
 * @param pathA Path to MIDI file for groove A (bars 1-8)
 * @param pathB Path to MIDI file for groove B (bars 9-16)
 * @param pathC Path to MIDI file for groove C (bars 17-24)
 */
export async function loadThreeGrooves(
  pathA: string,
  pathB: string,
  pathC: string
): Promise<boolean> {
  console.log('[VirtualMidiAdapter] loadThreeGrooves() called:', {
    pathA,
    pathB,
    pathC,
    executionMode,
  });

  if (executionMode === 'simulation') {
    console.log('[VirtualMidiAdapter] Loading in SIMULATION mode');
    return simulatedLoadGrooves(pathA, pathB, pathC);
  }
  if (executionMode === 'electron') {
    console.log('[VirtualMidiAdapter] Loading in ELECTRON mode');
    return electronLoadGrooves(pathA, pathB, pathC);
  }
  console.log('[VirtualMidiAdapter] Loading in NODE mode');
  return nodeLoadGrooves(pathA, pathB, pathC);
}

/**
 * Start playback
 * @param options Playback options
 * @param onBarChange Callback for bar changes
 * @param onComplete Callback when playback completes (24 bars)
 */
export async function start(
  options: { loop?: boolean; bpm?: number; totalBars?: number },
  onBarChange?: BarChangeCallback,
  onComplete?: () => void
): Promise<boolean> {
  console.log('[VirtualMidiAdapter] start() called with:', {
    options,
    executionMode,
    isConnected: state.isConnected,
    loadedGrooves: state.loadedGrooves,
  });

  // Store the completion callback
  playbackCompleteCallback = onComplete || null;

  if (!state.isConnected) {
    console.error('[VirtualMidiAdapter] Not connected, call connect() first');
    return false;
  }

  if (!state.loadedGrooves.A || !state.loadedGrooves.B || !state.loadedGrooves.C) {
    console.error('[VirtualMidiAdapter] Grooves not loaded, call loadThreeGrooves() first');
    return false;
  }

  console.log('[VirtualMidiAdapter] Proceeding with executionMode:', executionMode);

  if (executionMode === 'simulation') {
    console.log('[VirtualMidiAdapter] Using SIMULATION mode');
    simulatedStart(options, onBarChange);
    return true;
  }

  if (executionMode === 'electron') {
    console.log('[VirtualMidiAdapter] Using ELECTRON mode - spawning Python controller');
    await electronStart(options, onBarChange);
    return true;
  }

  console.log('[VirtualMidiAdapter] Using NODE mode');
  nodeStart(options, onBarChange);
  return true;
}

/**
 * Stop playback
 */
export async function stop(): Promise<boolean> {
  if (executionMode === 'simulation') {
    simulatedStop();
    return true;
  }

  if (executionMode === 'electron') {
    await electronStop();
    return true;
  }

  nodeStop();
  return true;
}

/**
 * Set playback BPM
 * @param bpm Tempo in beats per minute
 */
export async function setBpm(bpm: number): Promise<boolean> {
  if (bpm < 40 || bpm > 300) {
    console.error(`[VirtualMidiAdapter] Invalid BPM: ${bpm}. Must be 40-300.`);
    return false;
  }

  if (executionMode === 'simulation') {
    state.bpm = bpm;
    // If playing, restart with new BPM
    if (state.isPlaying && simulationInterval) {
      const wasCallback = barChangeCallback;
      simulatedStop();
      simulatedStart({ bpm }, wasCallback || undefined);
    }
    return true;
  }

  if (executionMode === 'electron') {
    await electronSetBpm(bpm);
    return true;
  }

  nodeSetBpm(bpm);
  return true;
}

// ============================================================================
// UTILITY EXPORTS
// ============================================================================

/**
 * Check environment and log status
 */
export function logEnvironmentStatus(): void {
  console.log('[VirtualMidiAdapter] Environment status:');
  console.log(`  - Execution mode: ${executionMode}`);
  console.log(`  - Electron renderer: ${isElectronRenderer()}`);
  console.log(`  - Node.js environment: ${isNodeEnvironment()}`);
  console.log(`  - Can spawn processes: ${canSpawnProcesses()}`);
  console.log(`  - Python path: ${config.pythonPath}`);
  console.log(`  - Controller path: ${config.controllerPath}`);

  if (executionMode === 'simulation') {
    console.log('[VirtualMidiAdapter] Running in SIMULATION MODE - MIDI output will be simulated');
  } else if (executionMode === 'electron') {
    console.log('[VirtualMidiAdapter] Running in ELECTRON MODE - Using IPC for MIDI control');
  } else {
    console.log('[VirtualMidiAdapter] Running in NODE MODE - Direct subprocess spawning');
  }
}

/**
 * Get bar positions for grooves A, B, C
 */
export function getBarPositions(): [number, number, number] {
  return [1, 9, 17];
}

/**
 * Get bar position for a specific groove
 */
export function getBarForGroove(groove: 'A' | 'B' | 'C'): number {
  const positions: Record<'A' | 'B' | 'C', number> = { A: 1, B: 9, C: 17 };
  return positions[groove];
}

// ============================================================================
// NOTE REMAPPING
// ============================================================================

/**
 * Determine the target MIDI mapping for the user's active kit/plugin
 * Most plugins are set to EZdrummer mapping, but can be configured
 */
function getTargetMapping(): string {
  const activeKit = getActiveKit();
  if (!activeKit) return 'ezdrummer';

  const plugin = getPluginById(activeKit.pluginId);
  if (!plugin) return 'ezdrummer';

  // Check if plugin has a specific target mapping recommendation
  if (plugin.midiMapSetting?.toLowerCase().includes('ezdrummer')) return 'ezdrummer';
  if (plugin.midiMapSetting?.toLowerCase().includes('gm')) return 'gm';

  // Default to EZdrummer (most common target)
  return 'ezdrummer';
}

/**
 * Determine the remap preset to use for a given pack
 * Returns the remap string (e.g., 'iof_to_ez') or undefined if no remap needed
 */
export function getRemapForPack(packId: string, packName: string): string | undefined {
  const sourceMapping = getPackMidiMapping(packId, packName);
  const targetMapping = getTargetMapping();

  console.log(`[VirtualMidiAdapter] Remap check: pack "${packName}" uses ${sourceMapping}, target is ${targetMapping}`);

  // No remap needed if source and target are the same
  if (sourceMapping === targetMapping) {
    console.log('[VirtualMidiAdapter] No remap needed - mappings match');
    return undefined;
  }

  // Build remap preset name
  const remapPreset = `${sourceMapping.replace('_native', '')}_to_${targetMapping.replace('_native', '')}`;

  // Map to actual preset names
  const presetMap: Record<string, string> = {
    'iof_to_ezdrummer': 'iof_to_ez',
    'ezdrummer_to_iof': 'ez_to_iof',
    'iof_to_gm': 'iof_to_ez',  // GM ≈ EZdrummer for most purposes
    'gm_to_iof': 'ez_to_iof',
  };

  const actualPreset = presetMap[remapPreset];
  if (actualPreset) {
    console.log(`[VirtualMidiAdapter] Using remap preset: ${actualPreset}`);
    return actualPreset;
  }

  console.log(`[VirtualMidiAdapter] No remap preset found for ${remapPreset}`);
  return undefined;
}

/**
 * Set the note remap based on the pack being played
 * Call this before starting playback with grooves from a specific pack
 */
export function setRemapForPack(packId: string, packName: string): void {
  const remap = getRemapForPack(packId, packName);
  config.noteRemap = remap;
  console.log(`[VirtualMidiAdapter] Note remap set to: ${remap || 'none'}`);
}
