# Virtual MIDI Settings Specification

## Overview

Animal uses Virtual MIDI to send groove patterns to any DAW that exposes a virtual MIDI input. This is **DAW-agnostic** - works with Logic Pro, Pro Tools, Ableton, or any program that supports virtual MIDI inputs.

**Key Concept**: We send MIDI to the DAW's "Virtual In" port. The DAW routes it to whatever instrument track is armed/record-enabled. Could be a drum plugin, built-in drums, a synth - anything.

## Requirements

- **DAW with Virtual In support**: Logic Pro, Pro Tools, Ableton Live, etc.
- **Any MIDI instrument**: EZdrummer, Superior Drummer, Logic Drummer, Addictive Drums, BFD, built-in presets, synths - whatever receives MIDI
- **Track armed/input-monitored**: The receiving track must be set to receive from the Virtual In

## Settings Config

```typescript
interface VirtualMidiSettings {
  outputPort: string;           // Selected MIDI output port name (e.g., "Logic Pro Virtual In")
  autoConnect: boolean;         // Auto-connect on startup
  lastScannedPorts: string[];   // Cache of last seen ports
}
```

## UI Requirements

### MIDI Output Device Selector

**Location**: Settings panel or modal

**Components**:
1. **Dropdown/Select** - List of available MIDI output ports
2. **Refresh Button** - Re-scan for devices (user may open their DAW)
3. **Status Indicator** - Shows if currently connected
4. **Help Text** - Guidance for users

### Device Detection

```typescript
// Poll available MIDI outputs
async function getAvailableMidiOutputs(): Promise<string[]> {
  // Call Python script or use Web MIDI API
  // Returns: ["Logic Pro Virtual In", "Pro Tools Virtual In", "IAC Driver Bus 1", ...]
}
```

**Polling Behavior**:
- Scan on settings panel open
- Scan on refresh button click
- Optionally scan periodically (every 5s while panel open)

### Help Text

Display contextual help below the selector:

```
Select the MIDI destination for groove playback.

Animal sends MIDI to your DAW's virtual input. The DAW routes it to
whichever instrument track is armed (record-enabled or input-monitored).

Common Virtual In ports:
• Logic Pro Virtual In - Logic Pro X
• Pro Tools Virtual In - Pro Tools
• IAC Driver Bus - Universal routing (works with any app)

Don't see your DAW?
1. Make sure your DAW is running
2. Check that virtual MIDI is enabled in your DAW's preferences
3. For universal compatibility, enable IAC Driver:
   Audio MIDI Setup → Window → Show MIDI Studio →
   Double-click IAC Driver → Check "Device is online"
4. Click "Refresh" to re-scan for devices

Setup in your DAW:
1. Create a track with your drum instrument (any plugin or preset)
2. Set the track's MIDI input to receive from Virtual In (or "All")
3. Arm the track for recording or enable input monitoring
4. Animal's grooves will play through your drums!
```

### Expected Devices

| Device | When It Appears | Notes |
|--------|-----------------|-------|
| Logic Pro Virtual In | Logic Pro is running | Direct to Logic |
| Pro Tools Virtual In | Pro Tools is running | Direct to Pro Tools |
| IAC Driver Bus 1 | IAC enabled in Audio MIDI Setup | Universal - route to any app |
| Ableton Live | Ableton is running | May require IAC for some setups |

## Current Findings (2024-01-23)

When Logic Pro is running:

```
Available MIDI Outputs:
  1. Logic Pro Virtual In     ← USE THIS
```

Any track in Logic Pro that's armed will receive MIDI from Virtual In - doesn't matter if it's EZdrummer, Drummer, Ultrabeat, a third-party plugin, or a built-in drum kit preset.

## Implementation Notes

### Phase 1: Basic Implementation
- [ ] Add `virtualMidiSettings` to app config/context
- [ ] Create Python endpoint to list MIDI ports (`list_ports --json`)
- [ ] Create settings UI component with dropdown + refresh
- [ ] Save selected port to localStorage/config
- [ ] Update `VirtualMidiController` to use configured port

### Phase 2: Enhanced UX
- [ ] Add connection status indicator (connected/disconnected/error)
- [ ] Add "Test" button to send a test note
- [ ] Remember last working port
- [ ] Auto-fallback if selected port unavailable

### Phase 3: Advanced
- [ ] Support multiple simultaneous outputs
- [ ] MIDI channel selection per output
- [ ] Latency compensation settings

## API Design

### Python CLI

```bash
# List available ports (JSON output for parsing)
python virtual_midi_controller.py list_ports --json

# Output:
{
  "outputs": ["Logic Pro Virtual In", "IAC Driver Bus 1"],
  "inputs": ["Logic Pro Virtual Out"]
}

# Test connection
python virtual_midi_controller.py test --port "Logic Pro Virtual In"

# Play grooves
python virtual_midi_controller.py play \
  --midi-a /path/to/groove_a.mid \
  --midi-b /path/to/groove_b.mid \
  --midi-c /path/to/groove_c.mid \
  --port "Logic Pro Virtual In" \
  --loop
```

### Node.js Adapter

```typescript
// src/adapters/virtualMidiAdapter.ts

export async function listMidiPorts(): Promise<{
  outputs: string[];
  inputs: string[];
}> {
  const result = await runPythonScript('virtual_midi_controller.py', ['list_ports', '--json']);
  return JSON.parse(result);
}

export async function testConnection(port: string): Promise<boolean> {
  try {
    await runPythonScript('virtual_midi_controller.py', ['test', '--port', port]);
    return true;
  } catch {
    return false;
  }
}
```

### XState Context

```typescript
// Add to src/machine/types.ts

interface AnimalContext {
  // ... existing fields ...

  virtualMidi: {
    outputPort: string | null;
    isConnected: boolean;
    availablePorts: string[];
    error: string | null;
  };
}
```

## User Flow

1. User opens Settings
2. Sees "MIDI Output" section
3. Dropdown shows available ports (auto-scanned)
4. User doesn't see expected device
5. Reads help text: "Make sure your DAW is running"
6. Opens Logic Pro (or Pro Tools, Ableton, etc.)
7. Clicks "Refresh"
8. "[DAW] Virtual In" now appears
9. User selects it
10. Status shows "Connected"
11. User goes to DAW, creates drum track, arms it
12. Animal groove playback now routes to DAW → armed drum track

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                        Animal Voice Assistant                        │
│                                                                      │
│  ┌──────────────┐    ┌────────────────┐    ┌────────────────────┐  │
│  │ XState       │───>│ virtualMidi    │───>│ [DAW] Virtual In   │  │
│  │ Machine      │    │ Actor          │    │ (any DAW)          │  │
│  └──────────────┘    └────────────────┘    └─────────┬──────────┘  │
└──────────────────────────────────────────────────────┼──────────────┘
                                                       │
                                                       ▼
                                             ┌─────────────────────┐
                                             │    Your DAW         │
                                             │    ┌───────────┐    │
                                             │    │ Virtual In│    │
                                             │    └─────┬─────┘    │
                                             │          │          │
                                             │    ┌─────▼─────┐    │
                                             │    │ Armed     │    │
                                             │    │ Drum Track│    │
                                             │    │ (any      │    │
                                             │    │ instrument)│   │
                                             │    └───────────┘    │
                                             └─────────────────────┘
```

## DAW-Agnostic Design Principles

1. **No DAW-specific code** - We just send MIDI to a port name
2. **No instrument assumptions** - Works with any MIDI instrument
3. **User configures routing** - User is responsible for arming the right track in their DAW
4. **Fallback to IAC** - If DAW doesn't expose Virtual In, IAC Driver works universally on macOS
