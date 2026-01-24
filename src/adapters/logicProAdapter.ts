/**
 * Logic Pro Adapter - Bridge to Python automation scripts
 *
 * This adapter controls Logic Pro via Python scripts that use macOS accessibility APIs.
 *
 * IMPORTANT: This adapter requires a Node.js environment (Electron) to spawn Python
 * subprocesses. When running in a browser, it operates in "simulation mode" and
 * logs operations without actually controlling Logic Pro.
 *
 * Features:
 * - Environment detection (Node.js vs Browser)
 * - JSON communication with Python script
 * - Timeout handling
 * - Error normalization
 * - Simulation mode for development
 */

// ============================================================================
// TYPES
// ============================================================================

export interface LogicProConfig {
  pythonPath: string;
  scriptPath: string;
  barPositions: [number, number, number];
  timeoutMs: number;
  simulationMode: boolean;
}

export interface LogicProResult {
  success: boolean;
  data?: Record<string, unknown>;
  error?: string;
}

export interface LogicProPosition {
  bar: number;
  beat: number;
}

// ============================================================================
// ENVIRONMENT DETECTION
// ============================================================================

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
    // Dynamic require to avoid bundler issues
    require('child_process');
    return true;
  } catch {
    return false;
  }
}

// ============================================================================
// CONFIGURATION
// ============================================================================

const DEFAULT_CONFIG: LogicProConfig = {
  pythonPath: './scripts/logic-pro/venv/bin/python',
  scriptPath: './scripts/logic-pro/logic_control.py',
  barPositions: [1, 9, 17],
  timeoutMs: 15000,
  simulationMode: !canSpawnProcesses(),
};

let config: LogicProConfig = { ...DEFAULT_CONFIG };

// ============================================================================
// CONFIGURATION API
// ============================================================================

export function setLogicProConfig(newConfig: Partial<LogicProConfig>): void {
  config = { ...config, ...newConfig };
  console.log('[LogicProAdapter] Config updated:', config);
}

export function getLogicProConfig(): LogicProConfig {
  return { ...config };
}

export function isSimulationMode(): boolean {
  return config.simulationMode;
}

// ============================================================================
// SIMULATION MODE
// ============================================================================

/**
 * Simulated responses for browser development
 */
const simulatedState = {
  tempo: 120,
  bar: 1,
  beat: 1,
  isPlaying: false,
  loadedGrooves: [] as string[],
};

function simulateDelay(ms: number = 500): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function simulatedCommand(
  command: string,
  args: string[] = []
): Promise<LogicProResult> {
  console.log(`[LogicProAdapter:SIM] ${command}`, args);
  await simulateDelay(300);

  switch (command) {
    case 'get_tempo':
      return {
        success: true,
        data: { tempo: simulatedState.tempo, output: `Current tempo: ${simulatedState.tempo} BPM` }
      };

    case 'set_tempo':
      const bpm = parseInt(args[0], 10);
      if (bpm >= 5 && bpm <= 990) {
        simulatedState.tempo = bpm;
        return { success: true, data: { tempo: bpm } };
      }
      return { success: false, error: 'Invalid BPM' };

    case 'play':
      simulatedState.isPlaying = true;
      return { success: true, data: { playing: true } };

    case 'stop':
      simulatedState.isPlaying = false;
      return { success: true, data: { playing: false } };

    case 'set_bar':
      const bar = parseInt(args[0], 10);
      if (bar >= 1) {
        simulatedState.bar = bar;
        simulatedState.beat = 1;
        return { success: true, data: { bar, beat: 1 } };
      }
      return { success: false, error: 'Invalid bar' };

    case 'get_position':
      return {
        success: true,
        data: {
          bar: simulatedState.bar,
          beat: simulatedState.beat,
          output: `Playhead position: Bar ${simulatedState.bar}, Beat ${simulatedState.beat}`
        }
      };

    case 'load_grooves':
      simulatedState.loadedGrooves = args;
      await simulateDelay(1000); // Simulate longer loading time
      return {
        success: true,
        data: { loaded: args.length, grooves: args }
      };

    default:
      return { success: true, data: { command, args } };
  }
}

// ============================================================================
// PYTHON SUBPROCESS EXECUTION (Node.js only)
// ============================================================================

async function executeNodeCommand(
  command: string,
  args: string[] = []
): Promise<LogicProResult> {
  // This function is only called in Node.js environments
  const { spawn } = require('child_process');
  const path = require('path');

  return new Promise((resolve) => {
    const fullArgs = [config.scriptPath, '--json', command, ...args];

    console.log(`[LogicProAdapter] Executing: python ${fullArgs.join(' ')}`);

    const proc = spawn(config.pythonPath, fullArgs, {
      cwd: path.dirname(config.scriptPath),
      timeout: config.timeoutMs,
    });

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
          // Parse JSON output from Python script
          const jsonMatch = stdout.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const data = JSON.parse(jsonMatch[0]);
            if (data.success === false) {
              resolve({ success: false, error: data.error || 'Command failed' });
            } else {
              resolve({ success: true, data: data.data || data });
            }
          } else {
            resolve({ success: true, data: { output: stdout.trim() } });
          }
        } catch {
          resolve({ success: true, data: { output: stdout.trim() } });
        }
      } else {
        console.error(`[LogicProAdapter] Error:`, stderr || stdout);
        resolve({
          success: false,
          error: stderr || stdout || `Process exited with code ${code}`
        });
      }
    });

    proc.on('error', (err: Error) => {
      console.error(`[LogicProAdapter] Spawn error:`, err);
      resolve({
        success: false,
        error: err.message
      });
    });
  });
}

// ============================================================================
// COMMAND EXECUTION (Unified API)
// ============================================================================

async function executeCommand(
  command: string,
  args: string[] = []
): Promise<LogicProResult> {
  if (config.simulationMode) {
    return simulatedCommand(command, args);
  }
  return executeNodeCommand(command, args);
}

// ============================================================================
// HIGH-LEVEL API
// ============================================================================

/**
 * Check if Logic Pro is running and accessible
 */
export async function checkConnection(): Promise<boolean> {
  const result = await executeCommand('get_tempo');
  return result.success;
}

/**
 * Set Logic Pro tempo
 * @param bpm Tempo in beats per minute (5-990)
 */
export async function setTempo(bpm: number): Promise<boolean> {
  if (bpm < 5 || bpm > 990) {
    console.error(`[LogicProAdapter] Invalid BPM: ${bpm}. Must be 5-990.`);
    return false;
  }
  const result = await executeCommand('set_tempo', [String(Math.round(bpm))]);
  return result.success;
}

/**
 * Get current Logic Pro tempo
 */
export async function getTempo(): Promise<number | null> {
  const result = await executeCommand('get_tempo');
  if (result.success && result.data) {
    // Handle both JSON format and string output
    if (typeof result.data.tempo === 'number') {
      return result.data.tempo;
    }
    // Parse tempo from output like "Current tempo: 120.0 BPM"
    const output = String(result.data.output || '');
    const match = output.match(/(\d+\.?\d*)\s*BPM/i);
    return match ? parseFloat(match[1]) : null;
  }
  return null;
}

/**
 * Start playback
 */
export async function play(): Promise<boolean> {
  const result = await executeCommand('play');
  return result.success;
}

/**
 * Stop playback
 */
export async function stop(): Promise<boolean> {
  const result = await executeCommand('stop');
  return result.success;
}

/**
 * Go to specific bar position
 * @param bar Bar number (>= 1)
 */
export async function goToBar(bar: number): Promise<boolean> {
  if (bar < 1) {
    console.error(`[LogicProAdapter] Invalid bar: ${bar}. Must be >= 1.`);
    return false;
  }
  const result = await executeCommand('set_bar', [String(Math.floor(bar))]);
  return result.success;
}

/**
 * Get current playhead position
 */
export async function getPosition(): Promise<LogicProPosition | null> {
  const result = await executeCommand('get_position');
  if (result.success && result.data) {
    // Handle both JSON format and string output
    if (typeof result.data.bar === 'number') {
      return {
        bar: result.data.bar as number,
        beat: (result.data.beat as number) || 1,
      };
    }
    // Parse position from output like "Playhead position: Bar 1, Beat 1"
    const output = String(result.data.output || '');
    const barMatch = output.match(/Bar\s+(\d+)/i);
    const beatMatch = output.match(/Beat\s+(\d+)/i);
    return {
      bar: barMatch ? parseInt(barMatch[1], 10) : 1,
      beat: beatMatch ? parseInt(beatMatch[1], 10) : 1,
    };
  }
  return null;
}

/**
 * Load three MIDI grooves at configured bar positions
 * @param midiPaths Array of 3 absolute paths to MIDI files [A, B, C]
 */
export async function loadGrooves(
  midiPaths: [string, string, string]
): Promise<boolean> {
  // Validate paths are provided
  for (let i = 0; i < midiPaths.length; i++) {
    if (!midiPaths[i]) {
      console.error(`[LogicProAdapter] Missing MIDI path for groove ${['A', 'B', 'C'][i]}`);
      return false;
    }
  }

  const result = await executeCommand('load_grooves', midiPaths);
  return result.success;
}

/**
 * Go to the start of the project
 */
export async function goToStart(): Promise<boolean> {
  const result = await executeCommand('go_to_start');
  return result.success;
}

/**
 * Go to start and begin playback
 */
export async function playFromStart(): Promise<boolean> {
  const result = await executeCommand('play_from_start');
  return result.success;
}

// ============================================================================
// UTILITY EXPORTS
// ============================================================================

/**
 * Get bar positions for grooves A, B, C
 */
export function getBarPositions(): [number, number, number] {
  return [...config.barPositions] as [number, number, number];
}

/**
 * Get bar position for a specific groove
 */
export function getBarForGroove(groove: 'A' | 'B' | 'C'): number {
  const index = { A: 0, B: 1, C: 2 }[groove];
  return config.barPositions[index];
}

/**
 * Check environment and log status
 */
export function logEnvironmentStatus(): void {
  const isNode = isNodeEnvironment();
  const canSpawn = canSpawnProcesses();

  console.log('[LogicProAdapter] Environment status:');
  console.log(`  - Node.js environment: ${isNode}`);
  console.log(`  - Can spawn processes: ${canSpawn}`);
  console.log(`  - Simulation mode: ${config.simulationMode}`);

  if (config.simulationMode) {
    console.log('[LogicProAdapter] Running in SIMULATION MODE - Logic Pro commands will be simulated');
  }
}
