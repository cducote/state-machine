# Logic Pro Integration Transition Plan

This document outlines the strategy for integrating the Logic Pro automation scripts into the main AnimalAI state machine application.

---

## Table of Contents

1. [Code Review Summary](#code-review-summary)
2. [Architecture Overview](#architecture-overview)
3. [File Structure Proposal](#file-structure-proposal)
4. [Implementation Steps](#implementation-steps)
5. [Type Definitions](#type-definitions)
6. [Node.js Bridge Implementation](#nodejs-bridge-implementation)
7. [XState Actor Implementation](#xstate-actor-implementation)
8. [State Machine Modifications](#state-machine-modifications)
9. [Error Handling Strategy](#error-handling-strategy)
10. [Testing Approach](#testing-approach)
11. [Configuration Management](#configuration-management)

---

## Code Review Summary

### Overall Assessment

The `logic_control.py` script is well-structured and demonstrates solid understanding of macOS accessibility APIs. It successfully controls Logic Pro for the target use cases. However, several improvements are recommended before production integration.

### Code Quality: 7/10

**Strengths:**
- Clear class organization with `LogicControl` encapsulating all functionality
- Good separation between public API and internal helper methods
- Comprehensive CLI interface for testing individual features
- Fullscreen detection with user prompt is thoughtful UX

**Areas for Improvement:**

1. **Bare except clauses (lines 43-45, 68-73)**
   ```python
   # Current - catches everything including KeyboardInterrupt
   except:
       pass

   # Recommended
   except (AttributeError, TypeError, OSError) as e:
       logging.debug(f"Failed to get attribute: {e}")
       return None
   ```

2. **Import organization**
   - `subprocess` is imported at module level but also locally in methods
   - Local imports inside methods (`import subprocess`, `import os`) should be moved to top

3. **Magic numbers without constants**
   ```python
   # Current
   BAR_POSITIONS = bar_positions or [1, 9, 17]
   click_x = int(float(x_match.group(1)) + 50)  # Offset into header area
   click_y = int(float(y_match.group(1)) + 20)  # Offset from top

   # Recommended - define as class constants
   DEFAULT_BAR_POSITIONS = [1, 9, 17]
   TRACK_HEADER_OFFSET_X = 50
   TRACK_HEADER_OFFSET_Y = 20
   ```

4. **Missing type hints**
   - No type annotations on any methods
   - Would improve IDE support and documentation

5. **Print statements instead of logging**
   - All output uses `print()` - should use Python's `logging` module
   - Would allow configurable verbosity levels

### Security Review: 6/10

**Concerns:**

1. **AppleScript injection vulnerability (HIGH)**
   ```python
   # Current - midi_path is user input
   script = f'''
       keystroke "{midi_path}"
   '''
   # If midi_path contains quotes or special characters, this breaks or could execute unintended commands

   # Recommended - escape or validate paths
   import shlex
   safe_path = shlex.quote(midi_path)
   # Or use subprocess with array instead of osascript string
   ```

2. **No input validation on file paths**
   - `import_midi_at_bar` checks if file exists but doesn't validate it's actually a MIDI file
   - Should validate file extension and potentially file header

3. **No validation on numeric inputs**
   - `set_tempo`, `set_playhead_bar` accept any numeric input
   - Should validate BPM is within Logic Pro's valid range (5-990 BPM)
   - Should validate bar numbers are positive integers

4. **Subprocess calls without timeout**
   - AppleScript calls via `subprocess.run` have no timeout
   - If Logic Pro hangs, the script hangs indefinitely

### Hardcoded Values That Should Be Configurable

| Value | Location | Recommended Config |
|-------|----------|-------------------|
| Bar positions `[1, 9, 17]` | `load_three_grooves()` | Environment variable or config file |
| Sleep delays (0.2, 0.3, 0.5s) | Throughout | Config with sensible defaults |
| Max search depth (15) | `find_element()` | Class constant |
| Track number default (1) | `import_midi_at_bar()` | Method parameter (already is) |
| Fullscreen check flag | `__init__` | Already configurable |

### Edge Cases Not Handled

1. **Multiple Logic Pro windows** - assumes single window
2. **Logic Pro version differences** - menu paths may vary
3. **Non-English locales** - menu item names are hardcoded in English
4. **Multiple monitors** - coordinate calculations may fail
5. **Permission dialogs** - accessibility permissions could be revoked mid-operation
6. **File path with special characters** - spaces work but quotes, newlines don't

### Performance Observations

- Recursive element search (`find_element`, `find_all_elements`) could be slow with deep UI hierarchies
- Multiple AppleScript subprocess calls add latency
- No caching of discovered UI element positions

---

## Architecture Overview

The integration follows the existing AnimalAI architecture pattern:

```
State Machine (animalMachine.ts)
    |
    v
XState Actor (logicProActor.ts)
    |
    v
TypeScript Adapter (logicProAdapter.ts)
    |
    v
Node.js child_process
    |
    v
Python Script (logic_control.py)
```

This maintains the project's principle of **actors for side effects** while keeping the machine definition pure.

---

## File Structure Proposal

### Final Location for Python Scripts

```
state-machine/
├── src/
│   ├── adapters/
│   │   ├── sttAdapter.ts          # Existing
│   │   ├── ttsAdapter.ts          # Existing
│   │   └── logicProAdapter.ts     # NEW: Node.js bridge
│   ├── actors/
│   │   ├── playbackActor.ts       # Existing (will be extended/replaced)
│   │   ├── grooveSearchActor.ts   # Existing
│   │   ├── narrationActor.ts      # Existing
│   │   └── logicProActor.ts       # NEW: XState actor
│   └── machine/
│       ├── animalMachine.ts       # Modify to use logicProActor
│       ├── types.ts               # Add Logic Pro types
│       ├── guards.ts              # Add Logic Pro guards
│       └── actions.ts             # Add Logic Pro actions
├── scripts/
│   └── logic-pro/                 # NEW: Python scripts location
│       ├── logic_control.py       # Main script (refactored)
│       ├── requirements.txt
│       └── venv/                  # Virtual environment
├── config/
│   └── logic-pro.config.json      # NEW: Configuration file
└── package.json                   # Add Python setup scripts
```

### Why This Structure

1. **Python scripts in `scripts/`** - Keeps non-JS code separate from `src/`
2. **Adapter in `src/adapters/`** - Matches existing pattern (sttAdapter, ttsAdapter)
3. **Actor in `src/actors/`** - Matches existing actor organization
4. **Config file** - Allows environment-specific settings without code changes

---

## Implementation Steps

### Phase 1: Preparation (Day 1)

1. **Refactor Python script**
   - Add type hints
   - Replace print with logging
   - Fix security issues (input validation, path escaping)
   - Extract hardcoded values to constants
   - Add JSON output mode for machine consumption

2. **Move Python scripts**
   ```bash
   mkdir -p scripts/logic-pro
   cp _logic-automation/logic_control.py scripts/logic-pro/
   cp _logic-automation/requirements.txt scripts/logic-pro/
   ```

3. **Update .gitignore**
   ```
   scripts/logic-pro/venv/
   ```

### Phase 2: Node.js Bridge (Day 2)

1. **Create `src/adapters/logicProAdapter.ts`**
   - Implement Python subprocess execution
   - Parse JSON output from Python
   - Handle errors and timeouts

2. **Add npm scripts**
   ```json
   {
     "scripts": {
       "logic:setup": "cd scripts/logic-pro && python3 -m venv venv && ./venv/bin/pip install -r requirements.txt",
       "logic:test": "cd scripts/logic-pro && ./venv/bin/python logic_control.py"
     }
   }
   ```

### Phase 3: XState Actor (Day 3)

1. **Create `src/actors/logicProActor.ts`**
   - Implement as `fromPromise` or `fromCallback` actor
   - Handle all Logic Pro commands
   - Emit events back to machine

2. **Add type definitions to `src/machine/types.ts`**

### Phase 4: Machine Integration (Day 4)

1. **Modify `animalMachine.ts`**
   - Replace simulated playback with Logic Pro control
   - Add new states for Logic Pro operations
   - Add error handling states

2. **Update guards and actions**

### Phase 5: Testing & Polish (Day 5)

1. **Integration testing**
2. **Error handling verification**
3. **Documentation updates**

---

## Type Definitions

Add to `src/machine/types.ts`:

```typescript
// ============================================================================
// LOGIC PRO TYPES
// ============================================================================

export interface LogicProConfig {
  pythonPath: string;           // Path to Python executable in venv
  scriptPath: string;           // Path to logic_control.py
  templatePath: string;         // Path to Logic Pro template
  barPositions: [number, number, number];  // Bar positions for A, B, C
  timeoutMs: number;            // Subprocess timeout
}

export interface LogicProState {
  isConnected: boolean;
  isPlaying: boolean;
  currentBar: number;
  currentBeat: number;
  tempo: number;
  loadedGrooves: {
    A: string | null;  // MIDI file path
    B: string | null;
    C: string | null;
  };
}

export interface LogicProCommand {
  type:
    | 'connect'
    | 'set_tempo'
    | 'get_tempo'
    | 'play'
    | 'stop'
    | 'go_to_bar'
    | 'load_grooves'
    | 'get_position';
  payload?: Record<string, unknown>;
}

export interface LogicProResult {
  success: boolean;
  data?: Record<string, unknown>;
  error?: string;
}

// ============================================================================
// LOGIC PRO EVENTS
// ============================================================================

export type LogicProEvent =
  | { type: 'LOGIC_PRO_CONNECTED' }
  | { type: 'LOGIC_PRO_DISCONNECTED'; error?: string }
  | { type: 'LOGIC_PRO_TEMPO_SET'; tempo: number }
  | { type: 'LOGIC_PRO_GROOVES_LOADED'; paths: string[] }
  | { type: 'LOGIC_PRO_PLAYBACK_STARTED' }
  | { type: 'LOGIC_PRO_PLAYBACK_STOPPED' }
  | { type: 'LOGIC_PRO_BAR_CHANGED'; bar: number }
  | { type: 'LOGIC_PRO_ERROR'; error: string };
```

Update `AnimalContext`:

```typescript
export interface AnimalContext {
  // ... existing fields ...

  // Logic Pro state
  logicPro: LogicProState | null;
  logicProError: string | null;
}
```

Update `AnimalEvent`:

```typescript
export type AnimalEvent =
  // ... existing events ...

  // Logic Pro events
  | LogicProEvent;
```

---

## Node.js Bridge Implementation

Create `src/adapters/logicProAdapter.ts`:

```typescript
/**
 * Logic Pro Adapter - Node.js bridge to Python automation scripts
 *
 * This adapter spawns Python processes to control Logic Pro via
 * accessibility APIs. It handles:
 * - Process spawning with proper environment
 * - JSON parsing of Python output
 * - Timeout handling
 * - Error normalization
 */

import { spawn } from 'child_process';
import path from 'path';
import type { LogicProCommand, LogicProResult, LogicProConfig } from '../machine/types';

// ============================================================================
// CONFIGURATION
// ============================================================================

const DEFAULT_CONFIG: LogicProConfig = {
  pythonPath: path.join(__dirname, '../../scripts/logic-pro/venv/bin/python'),
  scriptPath: path.join(__dirname, '../../scripts/logic-pro/logic_control.py'),
  templatePath: '/Users/chrissyd/Music/Logic/AnimalTemplate.logicx',
  barPositions: [1, 9, 17],
  timeoutMs: 10000,
};

let config: LogicProConfig = { ...DEFAULT_CONFIG };

// ============================================================================
// CONFIGURATION API
// ============================================================================

export function setLogicProConfig(newConfig: Partial<LogicProConfig>): void {
  config = { ...config, ...newConfig };
}

export function getLogicProConfig(): LogicProConfig {
  return { ...config };
}

// ============================================================================
// COMMAND EXECUTION
// ============================================================================

/**
 * Execute a Logic Pro command via Python subprocess
 */
export async function executeCommand(command: LogicProCommand): Promise<LogicProResult> {
  return new Promise((resolve) => {
    const args = buildArgs(command);

    console.log(`[LogicProAdapter] Executing: ${command.type}`, command.payload);

    const proc = spawn(config.pythonPath, [config.scriptPath, ...args], {
      timeout: config.timeoutMs,
      env: {
        ...process.env,
        // Ensure Python can find pyobjc packages
        PYTHONPATH: path.dirname(config.scriptPath),
      },
    });

    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    proc.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    proc.on('close', (code) => {
      if (code === 0) {
        try {
          // Try to parse JSON output if available
          const jsonMatch = stdout.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const data = JSON.parse(jsonMatch[0]);
            resolve({ success: true, data });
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

    proc.on('error', (err) => {
      console.error(`[LogicProAdapter] Spawn error:`, err);
      resolve({
        success: false,
        error: err.message
      });
    });
  });
}

// ============================================================================
// COMMAND BUILDERS
// ============================================================================

function buildArgs(command: LogicProCommand): string[] {
  switch (command.type) {
    case 'connect':
      return ['get_tempo']; // Simple command to verify connection

    case 'set_tempo':
      return ['set_tempo', String(command.payload?.bpm || 120)];

    case 'get_tempo':
      return ['get_tempo'];

    case 'play':
      return ['play'];

    case 'stop':
      return ['stop'];

    case 'go_to_bar':
      return ['set_bar', String(command.payload?.bar || 1)];

    case 'load_grooves':
      const paths = command.payload?.paths as string[];
      return ['load_grooves', ...paths];

    case 'get_position':
      return ['get_position'];

    default:
      return [];
  }
}

// ============================================================================
// HIGH-LEVEL API
// ============================================================================

/**
 * Check if Logic Pro is running and accessible
 */
export async function checkConnection(): Promise<boolean> {
  const result = await executeCommand({ type: 'connect' });
  return result.success;
}

/**
 * Set Logic Pro tempo
 */
export async function setTempo(bpm: number): Promise<boolean> {
  if (bpm < 5 || bpm > 990) {
    console.error(`[LogicProAdapter] Invalid BPM: ${bpm}. Must be 5-990.`);
    return false;
  }
  const result = await executeCommand({ type: 'set_tempo', payload: { bpm } });
  return result.success;
}

/**
 * Get current Logic Pro tempo
 */
export async function getTempo(): Promise<number | null> {
  const result = await executeCommand({ type: 'get_tempo' });
  if (result.success && result.data) {
    // Parse tempo from output like "Current tempo: 120.0 BPM"
    const match = String(result.data.output).match(/(\d+\.?\d*)\s*BPM/i);
    return match ? parseFloat(match[1]) : null;
  }
  return null;
}

/**
 * Start playback
 */
export async function play(): Promise<boolean> {
  const result = await executeCommand({ type: 'play' });
  return result.success;
}

/**
 * Stop playback
 */
export async function stop(): Promise<boolean> {
  const result = await executeCommand({ type: 'stop' });
  return result.success;
}

/**
 * Go to specific bar
 */
export async function goToBar(bar: number): Promise<boolean> {
  if (bar < 1) {
    console.error(`[LogicProAdapter] Invalid bar: ${bar}. Must be >= 1.`);
    return false;
  }
  const result = await executeCommand({ type: 'go_to_bar', payload: { bar } });
  return result.success;
}

/**
 * Load three MIDI grooves at configured bar positions
 */
export async function loadGrooves(midiPaths: [string, string, string]): Promise<boolean> {
  // Validate all paths exist
  for (const p of midiPaths) {
    // Note: In browser context, we can't check file existence
    // The Python script will validate
    if (!p) {
      console.error(`[LogicProAdapter] Invalid MIDI path: ${p}`);
      return false;
    }
  }

  const result = await executeCommand({
    type: 'load_grooves',
    payload: { paths: midiPaths }
  });
  return result.success;
}

/**
 * Get current playhead position
 */
export async function getPosition(): Promise<{ bar: number; beat: number } | null> {
  const result = await executeCommand({ type: 'get_position' });
  if (result.success && result.data) {
    // Parse position from output
    const output = String(result.data.output);
    const barMatch = output.match(/Bar\s+(\d+)/i);
    const beatMatch = output.match(/Beat\s+(\d+)/i);
    return {
      bar: barMatch ? parseInt(barMatch[1]) : 1,
      beat: beatMatch ? parseInt(beatMatch[1]) : 1,
    };
  }
  return null;
}
```

---

## XState Actor Implementation

Create `src/actors/logicProActor.ts`:

```typescript
/**
 * Logic Pro Actor - XState actor for Logic Pro integration
 *
 * This actor wraps the logicProAdapter and provides:
 * - Connection management
 * - Playback state tracking
 * - Bar position polling during playback
 * - Error handling and recovery
 *
 * Actor Pattern:
 * - Uses fromCallback for continuous bar tracking
 * - Uses fromPromise for one-shot commands
 */

import { fromCallback, fromPromise } from 'xstate';
import * as logicPro from '../adapters/logicProAdapter';

// ============================================================================
// TYPES
// ============================================================================

export interface LoadGroovesInput {
  midiPaths: [string, string, string];
  tempo: number;
}

export interface PlayFromBarInput {
  bar: number;
}

// ============================================================================
// ONE-SHOT ACTORS (fromPromise)
// ============================================================================

/**
 * Connect to Logic Pro and verify accessibility
 */
export const connectToLogicProActor = fromPromise<boolean, void>(async () => {
  console.log('[LogicProActor] Connecting to Logic Pro...');
  const connected = await logicPro.checkConnection();

  if (!connected) {
    throw new Error('Could not connect to Logic Pro. Is it running and not in fullscreen?');
  }

  console.log('[LogicProActor] Connected to Logic Pro');
  return true;
});

/**
 * Load three grooves into Logic Pro
 */
export const loadGroovesActor = fromPromise<boolean, LoadGroovesInput>(
  async ({ input }) => {
    console.log('[LogicProActor] Loading grooves...', input.midiPaths);

    // Set tempo first
    const tempoSet = await logicPro.setTempo(input.tempo);
    if (!tempoSet) {
      throw new Error('Failed to set tempo in Logic Pro');
    }

    // Load the three grooves
    const loaded = await logicPro.loadGrooves(input.midiPaths);
    if (!loaded) {
      throw new Error('Failed to load grooves into Logic Pro');
    }

    console.log('[LogicProActor] Grooves loaded successfully');
    return true;
  }
);

/**
 * Set tempo in Logic Pro
 */
export const setTempoActor = fromPromise<boolean, { tempo: number }>(
  async ({ input }) => {
    console.log(`[LogicProActor] Setting tempo to ${input.tempo} BPM`);
    const success = await logicPro.setTempo(input.tempo);
    if (!success) {
      throw new Error('Failed to set tempo');
    }
    return true;
  }
);

/**
 * Go to specific bar position
 */
export const goToBarActor = fromPromise<boolean, { bar: number }>(
  async ({ input }) => {
    console.log(`[LogicProActor] Going to bar ${input.bar}`);
    const success = await logicPro.goToBar(input.bar);
    if (!success) {
      throw new Error(`Failed to go to bar ${input.bar}`);
    }
    return true;
  }
);

// ============================================================================
// CONTINUOUS ACTORS (fromCallback)
// ============================================================================

/**
 * Playback actor - starts playback and polls bar position
 * Emits LOGIC_PRO_BAR_CHANGED events as playhead moves
 */
export const playbackActor = fromCallback<
  { type: 'LOGIC_PRO_BAR_CHANGED'; bar: number } |
  { type: 'LOGIC_PRO_ERROR'; error: string },
  { startBar?: number }
>(({ sendBack, input }) => {
  console.log('[LogicProActor] Starting playback...');

  let isRunning = true;
  let lastBar = input?.startBar || 1;

  // Start playback
  (async () => {
    // Go to start position if specified
    if (input?.startBar) {
      await logicPro.goToBar(input.startBar);
    }

    // Start playing
    const started = await logicPro.play();
    if (!started) {
      sendBack({ type: 'LOGIC_PRO_ERROR', error: 'Failed to start playback' });
      return;
    }

    // Poll position every 200ms
    const pollInterval = setInterval(async () => {
      if (!isRunning) {
        clearInterval(pollInterval);
        return;
      }

      const position = await logicPro.getPosition();
      if (position && position.bar !== lastBar) {
        lastBar = position.bar;
        sendBack({ type: 'LOGIC_PRO_BAR_CHANGED', bar: position.bar });
      }
    }, 200);
  })();

  // Cleanup function
  return () => {
    console.log('[LogicProActor] Stopping playback...');
    isRunning = false;
    logicPro.stop();
  };
});

/**
 * Audition actor - plays through grooves A, B, C at their bar positions
 * Emits events as each groove starts
 */
export const auditionActor = fromCallback<
  { type: 'TICK_BAR' } |
  { type: 'AUDITION_GROOVE_STARTED'; groove: 'A' | 'B' | 'C' } |
  { type: 'LOGIC_PRO_ERROR'; error: string },
  { barPositions: [number, number, number]; barsPerGroove: number }
>(({ sendBack, input }) => {
  console.log('[LogicProActor] Starting audition...');

  const { barPositions, barsPerGroove } = input;
  let isRunning = true;
  let currentGrooveIndex = 0;
  let barsInCurrentGroove = 0;

  const grooveLabels: ('A' | 'B' | 'C')[] = ['A', 'B', 'C'];

  (async () => {
    // Go to first groove position
    await logicPro.goToBar(barPositions[0]);
    await logicPro.play();

    sendBack({ type: 'AUDITION_GROOVE_STARTED', groove: 'A' });

    // Poll and track bar changes
    let lastBar = barPositions[0];

    const pollInterval = setInterval(async () => {
      if (!isRunning) {
        clearInterval(pollInterval);
        return;
      }

      const position = await logicPro.getPosition();
      if (!position) return;

      // Detect bar change
      if (position.bar !== lastBar) {
        lastBar = position.bar;
        barsInCurrentGroove++;

        sendBack({ type: 'TICK_BAR' });

        // Check if we need to move to next groove
        if (barsInCurrentGroove >= barsPerGroove && currentGrooveIndex < 2) {
          currentGrooveIndex++;
          barsInCurrentGroove = 0;

          // Jump to next groove position
          await logicPro.goToBar(barPositions[currentGrooveIndex]);
          sendBack({
            type: 'AUDITION_GROOVE_STARTED',
            groove: grooveLabels[currentGrooveIndex]
          });
        }
      }
    }, 200);
  })();

  return () => {
    console.log('[LogicProActor] Stopping audition...');
    isRunning = false;
    logicPro.stop();
  };
});

/**
 * Jamming actor - loops selected groove indefinitely
 * Emits TICK_BAR for each bar played
 */
export const jammingActor = fromCallback<
  { type: 'TICK_BAR' } |
  { type: 'LOGIC_PRO_ERROR'; error: string },
  { startBar: number; loopLength: number }
>(({ sendBack, input }) => {
  console.log(`[LogicProActor] Starting jam loop from bar ${input.startBar}`);

  let isRunning = true;
  let barsPlayed = 0;

  (async () => {
    await logicPro.goToBar(input.startBar);
    await logicPro.play();

    let lastBar = input.startBar;

    const pollInterval = setInterval(async () => {
      if (!isRunning) {
        clearInterval(pollInterval);
        return;
      }

      const position = await logicPro.getPosition();
      if (!position) return;

      if (position.bar !== lastBar) {
        lastBar = position.bar;
        barsPlayed++;

        sendBack({ type: 'TICK_BAR' });

        // Loop back to start if we've gone past the groove
        if (position.bar >= input.startBar + input.loopLength) {
          await logicPro.goToBar(input.startBar);
        }
      }
    }, 200);
  })();

  return () => {
    console.log('[LogicProActor] Stopping jam loop...');
    isRunning = false;
    logicPro.stop();
  };
});
```

---

## State Machine Modifications

### Changes to `animalMachine.ts`

1. **Replace simulated playback with Logic Pro actors**

```typescript
// In auditioning state
auditioning: {
  description: 'Playing through grooves A, B, C in Logic Pro.',
  entry: ['logEntry'],
  exit: ['logExit'],
  invoke: {
    src: auditionActor,  // Changed from barTimerActor
    input: ({ context }: { context: AnimalContext }) => ({
      barPositions: context.logicProConfig?.barPositions || [1, 9, 17],
      barsPerGroove: context.auditionBars,
    }),
  } as any,
  on: {
    TICK_BAR: {
      target: 'auditioning',
      actions: ['decrementBars'],
    },
    // ... rest unchanged
  },
},
```

2. **Add Logic Pro connection state**

```typescript
// New initial state before idleArmed
states: {
  // NEW: Connect to Logic Pro on startup
  connectingToLogicPro: {
    description: 'Connecting to Logic Pro...',
    invoke: {
      src: connectToLogicProActor,
      onDone: {
        target: 'idleArmed',
        actions: ['setLogicProConnected'],
      },
      onError: {
        target: 'logicProError',
        actions: ['setLogicProError'],
      },
    },
  },

  // NEW: Logic Pro error state
  logicProError: {
    description: 'Could not connect to Logic Pro.',
    on: {
      RETRY_CONNECTION: {
        target: 'connectingToLogicPro',
      },
    },
  },

  // Existing states...
}
```

3. **Add groove loading state**

```typescript
// Before announceAudition
loadingGroovesToLogicPro: {
  description: 'Loading MIDI files into Logic Pro...',
  entry: ['logEntry'],
  exit: ['logExit'],
  invoke: {
    src: loadGroovesActor,
    input: ({ context }: { context: AnimalContext }) => ({
      midiPaths: context.candidates!.map(c => c.midiPath) as [string, string, string],
      tempo: context.tempoBpm,
    }),
    onDone: {
      target: 'announceAudition',
    },
    onError: {
      target: '#animalVoiceFlow.error',
      actions: ['storeError'],
    },
  } as any,
},
```

### Changes to `types.ts`

Add `midiPath` to Candidate:

```typescript
export interface Candidate {
  id: GrooveId;
  title: string;
  description: string;
  midiPath: string;  // NEW: Absolute path to MIDI file
}
```

### Changes to `actions.ts`

Add Logic Pro actions:

```typescript
export const actions = {
  // ... existing actions ...

  setLogicProConnected: assign({
    logicPro: () => ({
      isConnected: true,
      isPlaying: false,
      currentBar: 1,
      currentBeat: 1,
      tempo: 120,
      loadedGrooves: { A: null, B: null, C: null },
    }),
  }),

  setLogicProError: assign({
    logicProError: (_, event: any) => event.error?.message || 'Connection failed',
  }),

  updateLogicProBar: assign({
    logicPro: ({ context }, event: { bar: number }) => ({
      ...context.logicPro!,
      currentBar: event.bar,
    }),
  }),
};
```

---

## Error Handling Strategy

### Error Categories

| Category | Source | Handling |
|----------|--------|----------|
| Connection | Logic Pro not running | Show error UI, allow retry |
| Connection | Fullscreen mode | Show prompt to exit fullscreen |
| Permission | Accessibility denied | Show instructions to grant permission |
| Timeout | Script takes too long | Retry once, then error state |
| File | MIDI file not found | Log warning, skip that groove |
| Script | Python exception | Catch and log, transition to error state |

### Recovery Patterns

1. **Automatic retry for transient errors**
   ```typescript
   invoke: {
     src: loadGroovesActor,
     onError: [
       {
         guard: 'isRetryableError',
         target: 'loadingGroovesToLogicPro', // Retry
         actions: ['incrementRetryCount'],
       },
       {
         target: '#animalVoiceFlow.error',
         actions: ['storeError'],
       },
     ],
   }
   ```

2. **User intervention for permission errors**
   - Display modal with instructions
   - Provide "Check Again" button

3. **Graceful degradation**
   - If Logic Pro unavailable, fall back to simulated playback
   - Guard: `isLogicProAvailable`

---

## Testing Approach

### Unit Tests

1. **Adapter tests** (`logicProAdapter.test.ts`)
   - Mock `child_process.spawn`
   - Test argument building
   - Test output parsing
   - Test timeout handling

2. **Actor tests** (`logicProActor.test.ts`)
   - Use XState's `createActor` for testing
   - Mock adapter functions
   - Test event emissions

### Integration Tests

1. **Manual test checklist**
   - [ ] Logic Pro launches when not running
   - [ ] Tempo is set correctly
   - [ ] MIDI files load at correct bars
   - [ ] Playback starts and stops
   - [ ] Bar position updates during playback
   - [ ] Graceful handling when Logic Pro closes

2. **Automated smoke test**
   ```bash
   npm run test:logic-pro
   ```
   - Verifies Python environment setup
   - Verifies Logic Pro connectivity
   - Runs basic command sequence

### Test Environment Setup

```bash
# Setup virtual environment
npm run logic:setup

# Verify Python script works standalone
npm run logic:test get_tempo

# Run integration tests (requires Logic Pro running)
npm run test:logic-pro-integration
```

---

## Configuration Management

### Configuration File

Create `config/logic-pro.config.json`:

```json
{
  "pythonPath": "./scripts/logic-pro/venv/bin/python",
  "scriptPath": "./scripts/logic-pro/logic_control.py",
  "templatePath": "/Users/chrissyd/Music/Logic/AnimalTemplate.logicx",
  "barPositions": [1, 9, 17],
  "barsPerGroove": 8,
  "timeoutMs": 10000,
  "retryAttempts": 2,
  "retryDelayMs": 1000,
  "pollIntervalMs": 200
}
```

### Environment Variables

Add to `.env`:

```env
# Logic Pro Integration
VITE_LOGIC_PRO_ENABLED=true
VITE_LOGIC_PRO_TEMPLATE_PATH=/Users/chrissyd/Music/Logic/AnimalTemplate.logicx
VITE_LOGIC_PRO_BAR_A=1
VITE_LOGIC_PRO_BAR_B=9
VITE_LOGIC_PRO_BAR_C=17
```

### Runtime Configuration

```typescript
// In AppShell.tsx or main entry point
import { setLogicProConfig } from './adapters/logicProAdapter';

// Load config at startup
if (import.meta.env.VITE_LOGIC_PRO_ENABLED === 'true') {
  setLogicProConfig({
    templatePath: import.meta.env.VITE_LOGIC_PRO_TEMPLATE_PATH,
    barPositions: [
      parseInt(import.meta.env.VITE_LOGIC_PRO_BAR_A || '1'),
      parseInt(import.meta.env.VITE_LOGIC_PRO_BAR_B || '9'),
      parseInt(import.meta.env.VITE_LOGIC_PRO_BAR_C || '17'),
    ],
  });
}
```

---

## Checklist Summary

### Pre-Integration
- [ ] Refactor `logic_control.py` (security, logging, types)
- [ ] Add JSON output mode to Python script
- [ ] Move scripts to `scripts/logic-pro/`
- [ ] Create config file structure
- [ ] Update `.gitignore`

### Implementation
- [ ] Create `src/adapters/logicProAdapter.ts`
- [ ] Create `src/actors/logicProActor.ts`
- [ ] Add types to `src/machine/types.ts`
- [ ] Add actions to `src/machine/actions.ts`
- [ ] Add guards to `src/machine/guards.ts`
- [ ] Modify `animalMachine.ts`
- [ ] Add npm scripts for setup

### Testing
- [ ] Unit tests for adapter
- [ ] Unit tests for actor
- [ ] Integration test script
- [ ] Manual testing checklist

### Documentation
- [ ] Update `CLAUDE.md` with Logic Pro section
- [ ] Update README with setup instructions
- [ ] Add troubleshooting guide

---

## Appendix: Python Script Refactoring Checklist

Before integration, apply these changes to `logic_control.py`:

1. [ ] Add module-level `logging` setup
2. [ ] Replace all `print()` with `logging.info/debug/error`
3. [ ] Add type hints to all methods
4. [ ] Move all `import subprocess` to top of file
5. [ ] Extract magic numbers to class constants
6. [ ] Add input validation (BPM range, bar numbers, file paths)
7. [ ] Escape file paths in AppleScript strings
8. [ ] Add `--json` flag for machine-readable output
9. [ ] Add timeout parameter to subprocess calls
10. [ ] Add comprehensive docstrings
11. [ ] Handle specific exceptions instead of bare `except`
