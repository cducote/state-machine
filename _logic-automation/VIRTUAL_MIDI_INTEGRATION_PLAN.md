# Virtual MIDI Controller Integration Plan

## Prompt for New Claude Code Session

Copy and paste the following prompt into a new Claude Code session:

---

**TASK: Implement Virtual MIDI Controller Integration for Animal Voice Assistant**

I need you to integrate a Python-based Virtual MIDI Controller into the Animal Voice Assistant's XState state machine. The controller already exists and works - you need to create the TypeScript/React bridge.

**Read these files first to understand the architecture:**
1. `/Users/chrissyd/state-machine/CLAUDE.md` - Project overview
2. `/Users/chrissyd/state-machine/_logic-automation/VIRTUAL_MIDI_INTEGRATION_PLAN.md` - This implementation plan
3. `/Users/chrissyd/state-machine/_logic-automation/virtual_midi_controller.py` - The working MIDI controller
4. `/Users/chrissyd/state-machine/src/machine/animalMachine.ts` - State machine
5. `/Users/chrissyd/state-machine/src/actors/playbackActor.ts` - Current playback actor
6. `/Users/chrissyd/state-machine/src/adapters/logicProAdapter.ts` - Adapter pattern example

**Implementation order:**
1. Create `src/adapters/virtualMidiAdapter.ts` - TypeScript wrapper for Python controller
2. Create `src/actors/virtualMidiActor.ts` - XState actors for MIDI playback
3. Update `src/machine/types.ts` - Add VirtualMidiState to context
4. Update `src/machine/guards.ts` - Add isVirtualMidiEnabled guard
5. Update `src/machine/actions.ts` - Add MIDI-related actions
6. Update `src/machine/animalMachine.ts` - Wire up new actors
7. Add configuration to enable Virtual MIDI mode

**Key constraints:**
- The Virtual MIDI controller is Python-based and must be spawned as a subprocess
- This only works in Electron/Node.js environment (not browser)
- Must fallback gracefully to simulation mode in browser
- Preserve the existing simulated playback for development
- The bar tracking callback from Python needs to emit TICK_BAR events

Start with Phase 1 (the adapter) and verify each phase works before proceeding.

---

## Architecture Overview

### Current Flow (Simulated)
```
grooveSearchActor → candidates with localPath
                          ↓
                    announceAudition
                          ↓
           auditioning (barTimerActor: setInterval TICK_BAR)
                          ↓
      decrementBars → nextGroove → auditionComplete
                          ↓
                       jamming
```

### New Flow (Virtual MIDI)
```
grooveSearchActor → candidates with localPath
                          ↓
                    loadingMidi (virtualMidiLoadActor)
                          ↓
                    announceAudition
                          ↓
           auditioning (virtualMidiAuditionActor: real MIDI)
                          ↓
      Python callback → TICK_BAR → state machine updates
                          ↓
       bar 8 → nextGroove → bar 16 → nextGroove → bar 24 → complete
                          ↓
                  jamming (virtualMidiJamActor)
```

---

## Phase 1: Virtual MIDI Adapter

**File:** `/Users/chrissyd/state-machine/src/adapters/virtualMidiAdapter.ts`

### Purpose
Bridge between TypeScript and the Python virtual_midi_controller.py script. Uses subprocess spawning (Node.js only) with stdout parsing for bar/beat tracking.

### Interface Design
```typescript
export interface VirtualMidiConfig {
  pythonPath: string;           // Path to Python interpreter
  controllerPath: string;       // Path to virtual_midi_controller.py
  midiOutputPort?: string;      // Optional MIDI port name
  simulationMode: boolean;      // True in browser, false in Electron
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
```

### Key Functions
```typescript
// Configuration
export function setVirtualMidiConfig(config: Partial<VirtualMidiConfig>): void;
export function isSimulationMode(): boolean;

// Connection
export async function connect(): Promise<boolean>;
export async function disconnect(): Promise<void>;
export async function listMidiPorts(): Promise<string[]>;

// Groove Loading
export async function loadThreeGrooves(
  pathA: string,
  pathB: string,
  pathC: string
): Promise<boolean>;

// Playback Control
export async function start(
  options: { loop?: boolean; bpm?: number },
  onBarChange?: BarChangeCallback
): Promise<boolean>;

export async function stop(): Promise<boolean>;
export async function setBpm(bpm: number): Promise<boolean>;

// State
export function getState(): VirtualMidiState;
```

### Implementation Notes

1. **Environment Detection**: Check for Node.js/Electron environment
2. **Subprocess Management**: Use `child_process.spawn`
3. **Simulation Mode**: For browser, simulate bar progression with setInterval
4. **Bar Tracking**: Parse stdout for "Bar X, Beat Y" pattern

---

## Phase 2: Virtual MIDI Actors

**File:** `/Users/chrissyd/state-machine/src/actors/virtualMidiActor.ts`

### Actors to Create

```typescript
import { fromCallback, fromPromise } from 'xstate';
import * as virtualMidi from '../adapters/virtualMidiAdapter';

// Load grooves into the controller
export const virtualMidiLoadActor = fromPromise<boolean, LoadMidiInput>(
  async ({ input }) => {
    await virtualMidi.connect();
    await virtualMidi.loadThreeGrooves(
      input.midiPaths[0],
      input.midiPaths[1],
      input.midiPaths[2]
    );
    return true;
  }
);

// Audition playback (24 bars, no loop)
export const virtualMidiAuditionActor = fromCallback<
  | { type: 'TICK_BAR' }
  | { type: 'AUDITION_GROOVE_STARTED'; groove: 'A' | 'B' | 'C' }
  | { type: 'MIDI_ERROR'; error: string },
  AuditionInput
>(({ sendBack, input }) => {
  let currentGroove: 'A' | 'B' | 'C' = 'A';
  let lastBar = 0;

  const onBarChange = (bar: number, beat: number) => {
    if (bar !== lastBar) {
      lastBar = bar;
      sendBack({ type: 'TICK_BAR' });

      // Detect groove transitions
      if (bar === 9 && currentGroove === 'A') {
        currentGroove = 'B';
        sendBack({ type: 'AUDITION_GROOVE_STARTED', groove: 'B' });
      } else if (bar === 17 && currentGroove === 'B') {
        currentGroove = 'C';
        sendBack({ type: 'AUDITION_GROOVE_STARTED', groove: 'C' });
      }
    }
  };

  virtualMidi.start({ loop: false, bpm: input.bpm }, onBarChange);
  sendBack({ type: 'AUDITION_GROOVE_STARTED', groove: 'A' });

  return () => virtualMidi.stop();
});

// Jamming playback (loop selected groove)
export const virtualMidiJamActor = fromCallback<
  { type: 'TICK_BAR' } | { type: 'MIDI_ERROR'; error: string },
  JamInput
>(({ sendBack, input }) => {
  const onBarChange = (bar: number, beat: number) => {
    sendBack({ type: 'TICK_BAR' });
  };

  virtualMidi.start({ loop: true, bpm: input.bpm }, onBarChange);

  return () => virtualMidi.stop();
});
```

---

## Phase 3: Update Types

**File:** `/Users/chrissyd/state-machine/src/machine/types.ts`

Add to context:
```typescript
virtualMidi: {
  enabled: boolean;
  connected: boolean;
  playing: boolean;
  currentBar: number;
  error: string | null;
};
```

---

## Phase 4: Update Guards

**File:** `/Users/chrissyd/state-machine/src/machine/guards.ts`

```typescript
isVirtualMidiEnabled: ({ context }) => context.virtualMidi.enabled,
isVirtualMidiConnected: ({ context }) => context.virtualMidi.connected,
```

---

## Phase 5: Update Actions

**File:** `/Users/chrissyd/state-machine/src/machine/actions.ts`

```typescript
setVirtualMidiConnected: assign({
  virtualMidi: ({ context }) => ({ ...context.virtualMidi, connected: true }),
}),

storeVirtualMidiError: assign({
  virtualMidi: ({ context }, { error }) => ({
    ...context.virtualMidi,
    error: error.message
  }),
}),

updateVirtualMidiBpm: assign({
  tempoBpm: ({ event }) => event.bpm,
}),
```

---

## Phase 6: Update State Machine

**File:** `/Users/chrissyd/state-machine/src/machine/animalMachine.ts`

### Add loadingMidi state after lookingUpGrooves

```typescript
loadingMidi: {
  description: 'Loading MIDI files into Virtual MIDI controller',
  invoke: {
    src: virtualMidiLoadActor,
    input: ({ context }) => ({
      midiPaths: [
        context.candidates[0].localPath,
        context.candidates[1].localPath,
        context.candidates[2].localPath,
      ],
      bpm: context.tempoBpm,
    }),
    onDone: {
      target: '#animalVoiceFlow.speaking.auditionIntro',
      actions: ['setVirtualMidiConnected'],
    },
    onError: {
      target: '#animalVoiceFlow.error',
      actions: ['storeVirtualMidiError'],
    },
  },
},
```

### Update lookingUpGrooves transition

```typescript
lookingUpGrooves: {
  invoke: {
    src: grooveSearchActor,
    onDone: [
      {
        guard: 'isVirtualMidiEnabled',
        target: 'loadingMidi',
        actions: ['storeCandidates', 'logSearchResults'],
      },
      {
        target: '#animalVoiceFlow.speaking.auditionIntro',
        actions: ['storeCandidates', 'logSearchResults'],
      },
    ],
  },
},
```

### Update auditioning invoke

```typescript
auditioning: {
  invoke: {
    src: ({ context }) =>
      context.virtualMidi.enabled
        ? virtualMidiAuditionActor
        : barTimerActor,
    input: ({ context }) => ({
      bpm: context.tempoBpm,
      barsPerGroove: context.auditionBars,
    }),
    // ... rest unchanged
  },
},
```

---

## Phase 7: Configuration

### Environment Variables (`.env`)

```
VITE_VIRTUAL_MIDI_ENABLED=true
VITE_MIDI_OUTPUT_PORT=Logic Pro Virtual In
```

### Initial Context

```typescript
virtualMidi: {
  enabled: import.meta.env.VITE_VIRTUAL_MIDI_ENABLED === 'true',
  connected: false,
  playing: false,
  currentBar: 1,
  error: null,
},
```

---

## Implementation Checklist

### Phase 1: Adapter
- [ ] Create `virtualMidiAdapter.ts`
- [ ] Implement environment detection
- [ ] Implement subprocess spawning
- [ ] Implement simulation mode fallback
- [ ] Implement bar change parsing from stdout
- [ ] Test: `listMidiPorts()` returns ports
- [ ] Test: `start()` plays MIDI through DAW

### Phase 2: Actors
- [ ] Create `virtualMidiActor.ts`
- [ ] Implement `virtualMidiLoadActor`
- [ ] Implement `virtualMidiAuditionActor`
- [ ] Implement `virtualMidiJamActor`
- [ ] Test: TICK_BAR events fire on bar changes

### Phase 3: Types
- [ ] Add `VirtualMidiState` to context
- [ ] Update `initialContext`

### Phase 4: Guards
- [ ] Add `isVirtualMidiEnabled`
- [ ] Add `isVirtualMidiConnected`

### Phase 5: Actions
- [ ] Add MIDI-related actions
- [ ] Export from actions.ts

### Phase 6: State Machine
- [ ] Add `loadingMidi` state
- [ ] Update `lookingUpGrooves` transitions
- [ ] Update `auditioning` actor selection
- [ ] Update `jamming` actor selection

### Phase 7: Configuration
- [ ] Add `.env` variables
- [ ] Wire up initial context

---

## Testing Strategy

### With Virtual MIDI
1. Set `VITE_VIRTUAL_MIDI_ENABLED=true`
2. Open DAW with armed drum track
3. Request a groove via voice
4. Verify: MIDI plays through DAW
5. Verify: Bar counter matches playback
6. Test: Tempo changes work
7. Test: Barge in stops playback

### Simulation Fallback
1. Set `VITE_VIRTUAL_MIDI_ENABLED=false`
2. Verify: Simulated playback works as before
3. Verify: No Python process spawned

---

## Rollback Plan

If issues arise:
1. Set `VITE_VIRTUAL_MIDI_ENABLED=false`
2. App falls back to simulated `barTimerActor`
3. No code changes needed

---

## Files Summary

### New Files
- `src/adapters/virtualMidiAdapter.ts`
- `src/actors/virtualMidiActor.ts`

### Modified Files
- `src/machine/types.ts`
- `src/machine/guards.ts`
- `src/machine/actions.ts`
- `src/machine/animalMachine.ts`
- `.env`

### Reference Files (Python - already working)
- `_logic-automation/virtual_midi_controller.py`
- `_logic-automation/VIRTUAL_MIDI_SETTINGS_SPEC.md`
