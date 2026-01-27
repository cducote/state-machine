# Virtual MIDI Controller Documentation

## Overview

The Virtual MIDI Controller is a core component of the AI Drummer application that enables real-time MIDI playback through any Digital Audio Workstation (DAW). It acts as a bridge between the application's state machine and professional audio software, allowing users to audition and jam with drum grooves using their favorite virtual instruments.

### Purpose

The Virtual MIDI Controller serves several key functions:

1. **DAW-Agnostic MIDI Output**: Sends MIDI data through virtual ports that any DAW can receive
2. **Groove Chaining**: Combines three MIDI files (A, B, C) into a seamless 24-bar sequence
3. **Real-Time Control**: Supports BPM changes, start/stop, and bar tracking during playback
4. **State Machine Integration**: Provides XState actors for reactive playback control

### Key Features

- Plays MIDI through any DAW's virtual input (Logic Pro, Pro Tools, Ableton, etc.)
- Works with any MIDI instrument (EZdrummer, Superior Drummer, Logic Drummer, etc.)
- Non-blocking background playback with progress callbacks
- BPM override capability (ignores embedded tempo)
- Automatic MIDI port detection with fallback to IAC Driver

---

## Architecture

The Virtual MIDI system follows a layered architecture that separates concerns between the state machine, TypeScript adapters, Electron IPC, and Python subprocess:

```
┌─────────────────────────────────────────────────────────────────────┐
│                         XState Machine                               │
│  (src/machine/animalMachine.ts)                                     │
│                                                                      │
│  States: loadingVirtualMidi → auditioning → jamming                 │
└─────────────────────────┬───────────────────────────────────────────┘
                          │ invokes
                          ▼
┌─────────────────────────────────────────────────────────────────────┐
│                      XState Actors                                   │
│  (src/actors/virtualMidiActor.ts)                                   │
│                                                                      │
│  - virtualMidiLoadActor (fromPromise)                               │
│  - virtualMidiAuditionActor (fromCallback)                          │
│  - virtualMidiJamActor (fromCallback)                               │
│  - virtualMidiReplayActor (fromCallback)                            │
└─────────────────────────┬───────────────────────────────────────────┘
                          │ calls
                          ▼
┌─────────────────────────────────────────────────────────────────────┐
│                   TypeScript Adapter                                 │
│  (src/adapters/virtualMidiAdapter.ts)                               │
│                                                                      │
│  Execution modes:                                                    │
│  - electron: Uses IPC to main process                               │
│  - node: Direct subprocess spawning                                 │
│  - simulation: Fake playback for browser development                │
└─────────────────────────┬───────────────────────────────────────────┘
                          │ IPC (in Electron mode)
                          ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    Electron Main Process                             │
│  (electron/main.ts)                                                 │
│                                                                      │
│  IPC Handlers:                                                       │
│  - midi:spawn    - Start Python controller                          │
│  - midi:stop     - Stop playback                                    │
│  - midi:command  - Send runtime commands (BPM change)               │
│  - midi:list-ports - Query available MIDI ports                     │
│  - midi:is-running - Check process status                           │
└─────────────────────────┬───────────────────────────────────────────┘
                          │ spawns subprocess
                          ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    Python Controller                                 │
│  (_logic-automation/virtual_midi_controller.py)                     │
│                                                                      │
│  - Loads and chains MIDI files                                      │
│  - Manages MIDI output via mido library                             │
│  - Sends bar/beat progress via stdout                               │
│  - Accepts commands via stdin (stop, bpm)                           │
└─────────────────────────┬───────────────────────────────────────────┘
                          │ sends MIDI
                          ▼
┌─────────────────────────────────────────────────────────────────────┐
│                        MIDI Output                                   │
│                                                                      │
│  Target ports (auto-detected):                                       │
│  1. Logic Pro Virtual In                                            │
│  2. IAC Driver                                                      │
│  3. Any available MIDI output                                       │
└─────────────────────────────────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────────────────┐
│                           DAW                                        │
│                                                                      │
│  Logic Pro, Pro Tools, Ableton Live, Reaper, etc.                   │
│  Receives MIDI on virtual input port                                │
│  Routes to drum instrument (EZdrummer, Superior Drummer, etc.)      │
└─────────────────────────────────────────────────────────────────────┘
```

### File Locations

| Component | Path |
|-----------|------|
| Python Controller | `_logic-automation/virtual_midi_controller.py` |
| TypeScript Adapter | `src/adapters/virtualMidiAdapter.ts` |
| XState Actors | `src/actors/virtualMidiActor.ts` |
| Electron IPC Handlers | `electron/main.ts` |
| Preload Bridge | `electron/preload.ts` |
| Type Definitions | `src/machine/types.ts` |
| Guards | `src/machine/guards.ts` |
| State Machine | `src/machine/animalMachine.ts` |

---

## How It Works

### Groove Chaining Concept

The controller chains three MIDI files into a single 24-bar sequence:

```
Bar Position:  1   2   3   4   5   6   7   8   9  10  11  12  13  14  15  16  17  18  19  20  21  22  23  24
              └───────── Groove A ─────────┘└───────── Groove B ─────────┘└───────── Groove C ─────────┘
```

Each groove occupies 8 bars by default. The user's DAW should be set to loop bars 1-25 (beat 1) for seamless playback.

### MIDI File Loading

When loading grooves, the Python controller:

1. Reads each MIDI file using the `mido` library
2. Extracts `ticks_per_beat` from the first file (typically 9600)
3. Calculates tick offsets for each groove position
4. Optionally extracts embedded tempo (can be overridden)

```python
# Tick offset calculation
tick_offset = (bar_offset - 1) * beats_per_bar * ticks_per_beat

# Example for groove B at bar 9:
# tick_offset = (9 - 1) * 4 * 9600 = 307200 ticks
```

### Playback Flow

1. **Initialization**: Python controller connects to MIDI output port
2. **Build Sequence**: All groove events are merged into a sorted list by absolute tick
3. **Playback Loop**: Events are sent with calculated delays based on tempo
4. **Progress Reporting**: Bar/beat position printed to stdout for IPC parsing
5. **Completion**: "Completed 24 bars" message triggers completion callback

### Communication Protocol

The Python controller uses stdin/stdout for bidirectional communication:

**Stdout Messages (Controller to Electron):**
```
Bar 1, Beat 1
Bar 2, Beat 1
...
Completed 24 bars in 12.05s
```

**Stdin Commands (Electron to Controller):**
```
stop        # Stop playback
bpm 140     # Change tempo to 140 BPM
```

### Timing and BPM

The controller supports both embedded tempo (from MIDI file metadata) and BPM override:

```python
# BPM override takes precedence
if self.override_bpm:
    effective_tempo = int(60_000_000 / self.override_bpm)
else:
    effective_tempo = self.tempo  # From MIDI file

# Calculate timing
seconds_per_tick = effective_tempo / 1_000_000 / self.ticks_per_beat
```

---

## Current Configuration

### Environment Variables

Configure the Virtual MIDI system via `.env`:

```env
# Enable Virtual MIDI integration
VITE_VIRTUAL_MIDI_ENABLED=true

# Optional: Specify MIDI output port (auto-detects if not set)
VITE_MIDI_OUTPUT_PORT="Logic Pro Virtual In"
```

### Default Configuration

From `src/machine/types.ts`:

```typescript
virtualMidiConfig: {
  enabled: import.meta.env?.VITE_VIRTUAL_MIDI_ENABLED === 'true',
  pythonPath: './_logic-automation/venv/bin/python3',
  controllerPath: './_logic-automation/virtual_midi_controller.py',
  midiOutputPort: import.meta.env?.VITE_MIDI_OUTPUT_PORT,
  barsPerGroove: 8,
}
```

### State Machine Configuration

The state machine maintains Virtual MIDI state in context:

```typescript
virtualMidi: {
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
  error: string | null;
}
```

---

## All Capabilities

### Currently Implemented

#### 1. MIDI Message Types

| Message Type | Status | Description |
|--------------|--------|-------------|
| Note On | Supported | Triggers drum hits |
| Note Off | Supported | Releases notes |
| All Notes Off (CC 123) | Supported | Sent on stop/disconnect |

#### 2. Playback Control

| Feature | Method | Description |
|---------|--------|-------------|
| Start | `start(loop, bpm)` | Begin playback |
| Stop | `stop()` | Stop and send all-notes-off |
| Set BPM | `set_bpm(bpm)` | Change tempo during playback |
| Get Position | `current_position` | Returns (bar, beat) tuple |

#### 3. Groove Loading

| Feature | Method | Description |
|---------|--------|-------------|
| Load Single | `load_groove(path, bar_offset)` | Load one MIDI file at position |
| Load Three | `load_three_grooves(a, b, c)` | Load A/B/C at bars 1, 9, 17 |

#### 4. Port Management

| Feature | CLI Command | Description |
|---------|-------------|-------------|
| List Ports | `list_ports --json` | Returns available MIDI I/O ports |
| Auto-detect | Default behavior | Finds Logic Pro Virtual In or IAC |

#### 5. Playback Modes

| Mode | Description |
|------|-------------|
| Blocking | `play(loop=False)` - Returns after 24 bars |
| Looping | `play(loop=True)` - Repeats until interrupted |
| Non-blocking | `start(loop=True)` - Background thread |

### XState Actor Events

The actors emit these events to the state machine:

```typescript
// Audition Actor
| { type: 'TICK_BAR' }                              // Each bar change
| { type: 'AUDITION_GROOVE_STARTED'; groove: 'A'|'B'|'C' }  // Groove transitions
| { type: 'AUDITION_COMPLETE' }                     // All 24 bars played
| { type: 'MIDI_ERROR'; error: string }             // Error occurred

// Jam Actor
| { type: 'TICK_BAR' }                              // Each bar change
| { type: 'MIDI_ERROR'; error: string }             // Error occurred

// Replay Actor
| { type: 'TICK_BAR' }                              // Each bar change
| { type: 'REPLAY_COMPLETE' }                       // Target bars reached
| { type: 'MIDI_ERROR'; error: string }             // Error occurred
```

---

## Integration Points

### State Machine Integration

The Virtual MIDI system integrates with these machine states:

```
sessionActive
├── loadingVirtualMidi     // Loads MIDI files
│   └── invoke: virtualMidiLoadActor
│
├── auditioning
│   ├── selectMode        // Guards check isVirtualMidiEnabled
│   ├── virtualMidiPlayback
│   │   └── invoke: virtualMidiAuditionActor
│   └── simulatedPlayback // Fallback when MIDI disabled
│
├── jamming
│   ├── selectMode
│   ├── virtualMidiPlayback
│   │   └── invoke: virtualMidiJamActor
│   └── simulatedPlayback
│
└── replayingOne
    ├── selectMode
    ├── virtualMidiPlayback
    │   └── invoke: virtualMidiJamActor
    └── simulatedPlayback
```

### Guards

```typescript
// Check if Virtual MIDI is enabled in config
isVirtualMidiEnabled({ context }): boolean

// Check if connected to MIDI port
isVirtualMidiConnected({ context }): boolean
```

### DAW Setup (Logic Pro Example)

1. **Create Virtual MIDI Track**
   - Add a Software Instrument track
   - Load drum plugin (Drummer, EZdrummer, etc.)
   - Enable record/input monitoring

2. **Configure MIDI Input**
   - Open Preferences > MIDI > Inputs
   - Ensure "Logic Pro Virtual In" is enabled

3. **Set Up Loop Region**
   - Set locators from bar 1 to bar 25 (beat 1)
   - Enable cycle mode for continuous playback

4. **Important**: Logic Pro must NOT be in fullscreen mode for automation to work

### Groove Search Integration

When grooves are found via search, their MIDI file paths are stored in candidates:

```typescript
interface Candidate {
  id: GrooveId;
  title: string;
  description: string;
  localPath?: string;  // Path to MIDI file
  bpm?: number;
  recordId?: number;
}
```

The `loadingVirtualMidi` state extracts these paths:

```typescript
input: ({ context }) => ({
  midiPaths: [
    context.candidates?.[0]?.localPath || '',
    context.candidates?.[1]?.localPath || '',
    context.candidates?.[2]?.localPath || '',
  ],
  bpm: context.searchLog?.filter?.bpm || context.sessionTempo,
})
```

---

## Future Possibilities

Based on the current architecture and MIDI capabilities, the following features could be added:

### 1. MIDI Input / Recording

The `mido` library supports MIDI input. Potential features:

```python
# Example: Listen for incoming MIDI
with mido.open_input() as port:
    for msg in port:
        if msg.type == 'note_on':
            # Record or trigger actions
```

**Use Cases:**
- Record user drumming for comparison
- Trigger state transitions from MIDI controller
- Capture performance timing data

### 2. MIDI Learn

Map MIDI control messages to application functions:

```python
# MIDI Learn mapping
midi_mappings = {
    (176, 1): 'tempo_up',      # CC 1 -> increase tempo
    (176, 2): 'tempo_down',    # CC 2 -> decrease tempo
    (176, 64): 'toggle_play',  # Sustain pedal -> play/pause
}
```

**Use Cases:**
- Control Animal with hardware MIDI controller
- Map drum pad hits to groove selection
- Use footswitch for hands-free control

### 3. Multi-Channel MIDI

Currently uses channel 0 for all output. Multi-channel support would enable:

```python
# Route different elements to different channels
self.port.send(mido.Message('note_on', channel=0, note=36))  # Kick to ch 1
self.port.send(mido.Message('note_on', channel=1, note=38))  # Snare to ch 2
self.port.send(mido.Message('note_on', channel=9, note=42))  # Hi-hat to drums
```

**Use Cases:**
- Separate drum elements for independent processing
- Layer multiple virtual instruments
- Route to hardware drum modules

### 4. MIDI Clock / Tempo Sync

Implement MIDI clock for DAW synchronization:

```python
# MIDI Clock messages
CLOCK = 0xF8  # Timing clock (24 per quarter note)
START = 0xFA  # Start playback
STOP = 0xFC   # Stop playback

# Send clock pulses
def send_clock(self):
    self.port.send(mido.Message('clock'))
```

**Use Cases:**
- Sync Animal's tempo to DAW master tempo
- Lock groove playback to DAW grid
- Coordinate with other MIDI devices

### 5. Transport Control

Send MIDI Machine Control (MMC) or transport messages:

```python
# Standard transport messages
def send_transport(self, command):
    if command == 'play':
        self.port.send(mido.Message('start'))
    elif command == 'stop':
        self.port.send(mido.Message('stop'))
    elif command == 'continue':
        self.port.send(mido.Message('continue'))
```

**Use Cases:**
- Start/stop DAW from Animal
- Sync playback position
- Automate recording

### 6. Program Changes

Switch instruments or patches via MIDI:

```python
# Change drum kit
self.port.send(mido.Message('program_change', channel=9, program=25))
```

**Use Cases:**
- Switch drum kits remotely
- Change sounds between sections
- A/B different drum patches

### 7. Control Changes (CC)

Send continuous controller data:

```python
# Common drum-related CCs
self.port.send(mido.Message('control_change', control=7, value=100))   # Volume
self.port.send(mido.Message('control_change', control=10, value=64))   # Pan
self.port.send(mido.Message('control_change', control=91, value=50))   # Reverb
```

**Use Cases:**
- Automate mixer levels
- Control effects sends
- Adjust hi-hat openness

### 8. Velocity Dynamics

Process note velocities before sending:

```python
def apply_dynamics(self, msg, style='compressed'):
    if msg.type == 'note_on':
        if style == 'compressed':
            # Reduce dynamic range
            msg.velocity = 64 + (msg.velocity - 64) // 2
        elif style == 'expanded':
            # Increase dynamic range
            msg.velocity = max(1, min(127, (msg.velocity - 64) * 2 + 64))
    return msg
```

**Use Cases:**
- Match groove dynamics to song section
- Create intensity variations
- Humanize or quantize velocities

### 9. Real-Time Note Manipulation

Transform notes during playback:

```python
def transpose(self, msg, semitones):
    if msg.type in ('note_on', 'note_off'):
        msg.note = max(0, min(127, msg.note + semitones))
    return msg

def remap_drums(self, msg, mapping):
    if msg.type in ('note_on', 'note_off'):
        msg.note = mapping.get(msg.note, msg.note)
    return msg
```

**Use Cases:**
- Map grooves between drum kits
- Transpose for different drum layouts
- Create variations on the fly

### 10. Groove Quantization

Apply swing or quantization in real-time:

```python
def apply_swing(self, tick, swing_amount=0.3):
    beat_position = tick % self.ticks_per_beat
    if beat_position > self.ticks_per_beat // 2:
        # Delay off-beat notes
        tick += int(self.ticks_per_beat * swing_amount / 4)
    return tick
```

**Use Cases:**
- Add swing to straight grooves
- Tighten loose performances
- Create genre-specific feels

---

## Setup Requirements

### System Requirements

- **Operating System**: macOS (CoreMIDI required for virtual ports)
- **Python**: 3.x with pip
- **Node.js**: Required for Electron
- **DAW**: Any DAW with virtual MIDI input support

### Python Environment Setup

1. **Create Virtual Environment**:
   ```bash
   cd _logic-automation
   python3 -m venv venv
   source venv/bin/activate
   ```

2. **Install Dependencies**:
   ```bash
   pip install mido python-rtmidi
   ```

   Note: `python-rtmidi` provides the MIDI backend for `mido` on macOS.

3. **Verify Installation**:
   ```bash
   python3 virtual_midi_controller.py list_ports
   ```

### MIDI Port Setup (macOS)

1. **Open Audio MIDI Setup**:
   - Applications > Utilities > Audio MIDI Setup
   - Window > Show MIDI Studio

2. **Enable IAC Driver** (if Logic Pro Virtual In unavailable):
   - Double-click "IAC Driver"
   - Check "Device is online"
   - Add a port if needed

3. **Verify Port Visibility**:
   ```bash
   python3 _logic-automation/virtual_midi_controller.py list_ports --json
   ```

   Expected output:
   ```json
   {
     "outputs": ["Logic Pro Virtual In", "IAC Driver Bus 1"],
     "inputs": ["IAC Driver Bus 1"]
   }
   ```

### Application Configuration

1. **Enable Virtual MIDI** in `.env`:
   ```env
   VITE_VIRTUAL_MIDI_ENABLED=true
   ```

2. **Optional: Specify Port**:
   ```env
   VITE_MIDI_OUTPUT_PORT="Logic Pro Virtual In"
   ```

3. **Start in Electron Mode**:
   ```bash
   npm run electron:dev
   ```

---

## CLI Usage

The Python controller can be used standalone for testing:

### List Available Ports

```bash
python3 _logic-automation/virtual_midi_controller.py list_ports
```

### Test MIDI Connection

```bash
python3 _logic-automation/virtual_midi_controller.py test
```

Sends a single note (MIDI 36, kick drum) to verify connection.

### Play Grooves (Blocking)

```bash
python3 _logic-automation/virtual_midi_controller.py play \
  --midi-a /path/to/groove_a.mid \
  --midi-b /path/to/groove_b.mid \
  --midi-c /path/to/groove_c.mid \
  --bpm 120 \
  --loop
```

### Play Grooves (Interactive)

```bash
python3 _logic-automation/virtual_midi_controller.py start \
  --midi-a /path/to/groove_a.mid \
  --midi-b /path/to/groove_b.mid \
  --midi-c /path/to/groove_c.mid \
  --bpm 120 \
  --loop
```

Interactive commands:
- `s` or `stop` - Stop playback
- `bpm 140` - Change tempo
- `q` or `quit` - Exit

### Specify Output Port

```bash
python3 _logic-automation/virtual_midi_controller.py play \
  --port "IAC Driver Bus 1" \
  --midi-a /path/to/groove.mid \
  --midi-b /path/to/groove.mid \
  --midi-c /path/to/groove.mid
```

---

## Troubleshooting

### No MIDI Output

1. **Check available ports**:
   ```bash
   python3 _logic-automation/virtual_midi_controller.py list_ports
   ```

2. **Verify DAW is receiving**:
   - Check DAW's MIDI input preferences
   - Enable input monitoring on drum track

3. **Test with simple note**:
   ```bash
   python3 _logic-automation/virtual_midi_controller.py test
   ```

### "No MIDI output ports available"

- Enable IAC Driver in Audio MIDI Setup
- Ensure DAW is running (Logic Pro Virtual In only appears when Logic is open)

### Grooves Not Playing

1. **Check file paths exist**:
   ```bash
   ls -la /path/to/groove.mid
   ```

2. **Verify MIDI files are valid**:
   ```bash
   python3 -c "import mido; print(mido.MidiFile('/path/to/groove.mid'))"
   ```

### Timing Issues

- Ensure DAW is NOT in record mode (can cause latency)
- Check buffer size in DAW audio preferences
- Verify system is not under heavy load

### Electron IPC Errors

1. **Check Electron mode is active**:
   ```bash
   npm run electron:dev
   ```

2. **Verify preload script loads**:
   - Open DevTools (Cmd+Shift+I)
   - Console should show `window.electronAPI` available

---

## Code Examples

### Starting Virtual MIDI Playback

```typescript
// From an XState action or service
import * as virtualMidi from '../adapters/virtualMidiAdapter';

// Connect to MIDI system
await virtualMidi.connect();

// Load three grooves
await virtualMidi.loadThreeGrooves(
  '/path/to/groove_a.mid',
  '/path/to/groove_b.mid',
  '/path/to/groove_c.mid'
);

// Start playback with bar change callback
await virtualMidi.start(
  { loop: true, bpm: 120 },
  (bar, beat) => {
    console.log(`Bar ${bar}, Beat ${beat}`);
  }
);

// Later: Stop playback
await virtualMidi.stop();
```

### Using the Audition Actor

```typescript
// In XState machine definition
import { virtualMidiAuditionActor } from '../actors/virtualMidiActor';

// State definition
auditioning: {
  invoke: {
    src: virtualMidiAuditionActor,
    input: ({ context }) => ({
      bpm: context.sessionTempo,
      barsPerGroove: 8,
    }),
  },
  on: {
    TICK_BAR: {
      actions: ['incrementBar'],
    },
    AUDITION_GROOVE_STARTED: {
      actions: ['setCurrentGroove'],
    },
    AUDITION_COMPLETE: {
      target: 'selection',
    },
    MIDI_ERROR: {
      target: 'error',
      actions: ['storeError'],
    },
  },
}
```

### Changing BPM During Playback

```typescript
// Via adapter
import { setBpm } from '../adapters/virtualMidiAdapter';
await setBpm(140);

// Via Electron API directly
await window.electronAPI.sendMidiCommand('bpm 140');
```

### Checking MIDI Status

```typescript
import { getState, isSimulationMode } from '../adapters/virtualMidiAdapter';

const state = getState();
console.log('Connected:', state.isConnected);
console.log('Playing:', state.isPlaying);
console.log('Current Bar:', state.currentBar);
console.log('BPM:', state.bpm);
console.log('Simulation Mode:', isSimulationMode());
```

---

## Summary

The Virtual MIDI Controller provides a robust, DAW-agnostic solution for playing drum grooves in the AI Drummer application. Its layered architecture separates concerns cleanly:

- **Python Layer**: Handles low-level MIDI file parsing and output
- **Electron Layer**: Manages subprocess lifecycle and IPC communication
- **TypeScript Adapter**: Provides a unified API with environment detection
- **XState Actors**: Enable reactive, cancellable playback operations

The system is designed for extensibility, with clear paths for adding MIDI input, multi-channel support, MIDI clock sync, and more advanced features as the application evolves.
