# Claude Context: AnimalAI Voice-Flow State Machine

## Project Overview

This is a **voice-driven state machine application** built with **XState v5 + React + TypeScript**. It demonstrates a production-ready architecture where the state machine acts as the application "spine" with clean separation of concerns.

**Key Concept**: The state machine is the source of truth. UI components are thin clients that only send events and render state. All business logic lives in the machine, guards, actions, and actors.

## Architecture Layers

### 1. State Machine (Core)
Location: `src/machine/`

- **animalMachine.ts** - The spine. Pure state machine definition with no side effects
- **types.ts** - Context, events, state types
- **guards.ts** - Pure boolean functions that determine transitions
- **actions.ts** - Synchronous context updates

**Important**: The machine is deterministic and testable. No async operations, no LLM calls, no timers in the machine itself.

### 2. Actors (Side Effects)
Location: `src/actors/`

- **playbackActor.ts** - Timer-based playback simulation with bar counting
- **grooveSearchActor.ts** - Deterministic groove search logic
- **narrationActor.ts** - LLM-powered narration using Ollama (phi3:mini)
- **logicProActor.ts** - Logic Pro integration (load grooves, audition, jamming)

**Pattern**: Actors are invoked by the machine and can be cancelled. They handle all async/side-effect operations.

### 3. Voice Layer
Location: `src/voice/`

- **intentRouter.ts** - Maps utterances → intents → machine events
- **responseBank.ts** - Fallback phrases when LLM is unavailable
- **aliases.ts** - Handles selection phrases (A/B/C, first/second/third)

**Voice Flow**: VoiceConsole → VOICE_UTTERANCE event → intentRouter → machine event

**Intent Routing Order**: Selection phrases are checked BEFORE session phrases to handle collisions like "let's go with the first one" (selection) vs "let's go" (new session).

### 4. Speech-to-Text Layer
Location: `src/adapters/`

- **sttAdapter.ts** - Dual-mode STT (Native Whisper in Electron, Web Speech API in browser)

**Features**:
- **Electron**: Native Whisper transcription via Python subprocess (offline, high-quality)
- **Browser**: Web Speech API fallback (Chrome, Edge, Safari)
- Real-time interim results during speech
- Automatic transcript normalization (e.g., "1:20 BPM" → "120 BPM")
- Pre-warming to avoid first-press latency
- Async submit flow with `pendingSubmitRef` for native STT

### 4b. Electron Layer
Location: `electron/`

- **main.ts** - Main process with IPC handlers for STT and MIDI subprocesses
- **preload.ts** - Secure bridge exposing `window.electronAPI`

**IPC Channels**:
- `stt:start`, `stt:stop`, `stt:prewarm` - Native STT control
- `stt:final`, `stt:recording`, `stt:error` - STT events to renderer
- `midi:spawn`, `midi:stop`, `midi:command` - Virtual MIDI control

### 4c. Python Automation Layer
Location: `_logic-automation/`

- **stt_whisper.py** - Whisper-based speech-to-text (offline, high-quality)
- **virtual_midi_controller.py** - Virtual MIDI output for DAW integration
- **venv/** - Python virtual environment with dependencies (whisper, pyobjc, etc.)

**Requirements**:
- Python 3.x with venv at `_logic-automation/venv/`
- Whisper model (auto-downloads on first use)
- macOS for virtual MIDI (uses CoreMIDI)

### 5. Database Layer
Location: `src/database/`

- **grooveQuery.ts** - Groove search with multi-dimensional filtering
- **grooveParser.ts** - Voice command → filter criteria extraction
- **preloadSearches.ts** - Pre-computed search results for faster response
- **types.ts** - Database types (GrooveRecord, GrooveFilter, SearchLogData)

### 6. UI Layer
Location: `src/ui/`

- **AppShell.tsx** - Main shell that manages machine instance, routes voice intents
- **views/**
  - **ProductionView.tsx** - Primary interface with nebula, voice input, chat panels
  - **DevView.tsx** - Development/debugging interface with all panels visible
- **panels/** - Individual UI panels (thin clients, no business logic)
  - **ChatLogPanel.tsx** - User message history with text input
  - **AnimalFeedPanel.tsx** - Animal's response history
  - **MicButton.tsx** - Push-to-talk microphone (used in DevView)
  - **VoiceConsole.tsx** - Preset buttons and voice input
  - **SearchLogPanel.tsx** - Search results display
  - **LogsPanel.tsx** - Voice log/history
  - **StatusPanel.tsx** - Current state display
  - **CandidatesPanel.tsx** - A/B/C groove selection
- **effects/**
  - **TalkingNebula.tsx** - Animated 3D nebula that responds to state

**Rule**: UI components only send events and display state. No business logic.

**Views**: Tab-switchable between Production (cosmic studio) and Dev (debug panels)

## State Hierarchy

```
idleArmed (powered on, not listening)
    ↓ WAKE
idleListening (awaiting wake command)
    ↓ NEW_SESSION
sessionActive (parent state)
    ├── waitingForRequest
    ├── clarifying (collects missing BPM/power_hand)
    ├── lookingUpGrooves (invokes grooveSearchActor)
    ├── announceAudition
    ├── auditioning (invokes playbackActor)
    ├── unsureSelection
    ├── replayingOne (replays single groove 16 bars)
    ├── jamming (invokes playbackActor)
    └── feedback (post-barge-in state)
error (recoverable)
```

### Speaking Substates

The `speaking` parallel state provides voice output cues:

```
speaking
├── wake
├── askVibe
├── auditionIntro
├── auditionComplete
├── unsure
├── jamming
├── bargeIn
├── feedback
├── clarifyBpm
├── clarifyPowerHand
├── clarifyBoth
├── tempoUp
├── tempoDown
├── moreOptions
├── moreOptionsIntro
└── sessionEnd
```

**Note**: `moreOptionsIntro` is used when preloaded results are available - it provides an acknowledgement line ("No problem dude, check these out") before playing new grooves. `moreOptions` is used when a fresh search is needed.

## Key Events

### Core Events
- `WAKE` - Activate listening mode
- `NEW_SESSION` - Start new groove session
- `VOICE_UTTERANCE` - Raw voice input (processed by intentRouter)
- `GROOVE_REQUEST` - Request groove search with description
- `SELECT_GROOVE` - Choose groove A/B/C
- `BARGE_IN` - Interrupt from any session state ("pause"), go to feedback
- `STOP` - Reset to idleArmed

### Clarification Events
- `NEEDS_CLARIFICATION` - Groove request missing required fields
- `CLARIFY_ANSWER` - User provides missing BPM or power_hand value

### Tempo Events
- `TEMPO_UP` - Increase session tempo by 10 BPM
- `TEMPO_DOWN` - Decrease session tempo by 10 BPM

### Replay Events
- `REPLAY_ALL` - Replay all 3 grooves from unsureSelection
- `REPLAY_ONE` - Replay a specific groove (A/B/C) for 16 bars

### Discovery Events
- `MORE_OPTIONS` - Request more similar grooves (excludes previously shown)

## Groove Search Requirements

### Required Fields

BPM and power_hand are **required** for groove searches. If missing, the clarification flow is triggered.

### Default Values

These fields have automatic defaults:
- `partType`: defaults to "verse"
- `genre`: defaults to "Pop/Rock/Country"

### Clarification Flow

1. User makes groove request missing BPM or power_hand
2. Machine transitions to `clarifying` state
3. Animal asks for the missing information:
   - Missing BPM: "What tempo are we going for?"
   - Missing power_hand: "What's the power hand?"
   - Missing both: "What tempo and power hand?"
4. User provides answer via `CLARIFY_ANSWER` event
5. If still incomplete, Animal asks again
6. Once complete, proceeds to `lookingUpGrooves`

### GrooveFilter Fields

Voice commands are parsed into filter criteria:

| Field | Example Voice | Parsed Value |
|-------|---------------|--------------|
| bpm | "120 BPM", "at 120", "around 100" | 120, 120, 100 |
| powerHand | "hi-hat", "ride", "kick" | "Hi-Hat Closed", "Ride", "Kick" |
| partType | "verse", "chorus", "fill" | "verse", "chorus", "fill" |
| timeSig | "4/4", "3 4", "six eight" | "4/4", "3/4", "6/8" |
| genre | "rock", "jazz", "funky" | "Rock", "Jazz", "Funk" |
| playStyle | "straight", "swing", "shuffle" | "Straight", "Swing", "Shuffle" |
| intensity | "high energy", "chill", "medium" | min=18, max=12, min=10/max=18 |

## Session Tempo System

### How It Works

- Session tempo is tracked in `context.sessionTempo`
- The tempo comes from the user's voice request (e.g., "120 BPM"), not the groove's native tempo
- Users can adjust tempo during feedback state
- When Logic Pro is enabled, the project tempo reflects the requested/session tempo

### Tempo Adjustment

- `TEMPO_UP`: Increases by 10 BPM
- `TEMPO_DOWN`: Decreases by 10 BPM

### Voice Commands

- Increase: "speed up", "faster", "pick up the tempo"
- Decrease: "slow down", "slower", "bring it down"

## Logic Pro Integration

### Overview

When enabled, the application controls Logic Pro to play actual MIDI grooves instead of simulated playback. The integration uses Python scripts that leverage macOS accessibility APIs.

### Architecture

```
State Machine → XState Actor → TypeScript Adapter → Python Script → Logic Pro
```

Files:
- `src/adapters/logicProAdapter.ts` - Bridge to Python scripts (Node.js subprocess)
- `src/actors/logicProActor.ts` - XState actors for Logic Pro operations
- `scripts/logic-pro/logic_control.py` - Python automation script

### Tempo Behavior

**Important**: The Logic Pro project tempo is set based on **what the user requests**, not the groove's native BPM.

- Grooves in the database have their own native BPM metadata
- When loading grooves into Logic Pro, the tempo is set from `searchLog.filter.bpm` (the user's requested tempo)
- This allows grooves recorded at different tempos to be played at the user's desired speed
- Fallback order: requested BPM → session tempo → default tempo (120)

Example: User says "give me a rock beat at 100 BPM" → Logic Pro tempo is set to 100 BPM, regardless of the groove's native tempo.

### Configuration

Logic Pro integration is controlled via `context.logicProConfig`:

```typescript
{
  barPositions: [1, 9, 17],  // Bar positions for grooves A, B, C
  barsPerGroove: 8,         // Bars per groove during audition
  enabled: false,           // Set to true to enable Logic Pro control
}
```

### Guards

- `isLogicProEnabled` - Check if Logic Pro integration is enabled
- `isLogicProConnected` - Check if Logic Pro is connected
- `candidatesHaveLocalPaths` - Check if candidates have MIDI file paths

### States

- `loadingToLogicPro` - Loads MIDI files into Logic Pro at bar positions 1, 9, 17

### Requirements

- Logic Pro must be running and **NOT in fullscreen mode**
- Python 3 with pyobjc installed (`scripts/logic-pro/venv/`)
- macOS accessibility permissions granted

### Simulation Mode

When running in browser (not Electron/Node.js), the adapter operates in simulation mode:
- Commands are logged but not executed
- Simulated responses are returned
- Useful for UI development without Logic Pro

## Feedback System

### Post-Barge-In Flow

User can say "pause" from **any session state** to interrupt:

1. Machine transitions to `feedback` state
2. Animal asks: "What do you think? Should we change it?"
3. User can:
   - Say "speed up" / "slow down" to adjust tempo
   - Say "what tempo" to hear current BPM
   - Say "more options" / "play more like this" for new candidates
   - Make a new groove request
   - Select a groove to resume jamming

### "More Options" Feature

- Searches for grooves similar to current selection
- Excludes previously shown grooves via `context.excludedGrooveIds`
- Triggered by "more options" or "play more like this"

**Flow with preloaded results:**
1. User says "more options"
2. → `speaking.moreOptionsIntro` (Animal says "No problem dude, check these out")
3. → `announceAudition` → `auditioning` (plays A, B, C)
4. → `speaking.auditionComplete` (Animal asks "A, B, or C?")

**Flow without preloaded results:**
1. User says "more options"
2. → `speaking.moreOptions` (Animal says "Let me find some more")
3. → `lookingUpGrooves` (search)
4. → `speaking.auditionIntro` → `announceAudition` → `auditioning`
5. → `speaking.auditionComplete`

## Preloaded Search Results

### How It Works

During audition, when groove B starts playing, the system pre-computes search results for common follow-up actions:

1. **More Options** - Same criteria, different results
2. **BPM Up** - Same criteria with +10 BPM
3. **BPM Down** - Same criteria with -10 BPM

### Benefits

- Instant response when user requests these actions
- No visible loading delay for common operations
- Falls back to fresh search if preloaded results not available

### Implementation

- `preloadSearchResults()` in `src/database/preloadSearches.ts`
- Triggered by `nextGroove` action when `auditionIndex === 0`
- Stored in `context.preloadedSearches`
- Guards check availability: `hasPreloadedMoreOptions`, `hasPreloadedBpmUp`, `hasPreloadedBpmDown`
- Used via actions: `usePreloadedMoreOptions`, `usePreloadedBpmUp`, `usePreloadedBpmDown`

## Speech-to-Text (STT)

### Dual-Mode STT

The app supports two STT backends:

- **Electron (Native)**: Uses Whisper via Python subprocess for offline, high-quality transcription
- **Browser**: Uses Web Speech API (Chrome, Edge, Safari)

The adapter auto-detects the environment and uses the appropriate backend.

### Electron Native STT Architecture

```
ProductionView → sttAdapter → IPC → electron/main.ts → Python subprocess (stt_whisper.py) → Whisper
```

Key files:
- `src/adapters/sttAdapter.ts` - Unified STT interface
- `electron/main.ts` - IPC handlers for STT subprocess
- `_logic-automation/stt_whisper.py` - Whisper-based transcription

### Push-to-Talk Flow (Production View)

1. **Hold Spacebar** → `startRecording()` → STT starts recording
2. **Speak** → Interim results shown in live transcript
3. **Release Spacebar** → `stopRecording()` sets `pendingSubmitRef = true`
4. **STT transcribes** → FINAL result arrives via IPC
5. **handleResult()** sees pending flag → submits transcript → resets state

**Important**: Native STT is async. The transcript arrives via IPC event AFTER key release, so we use a `pendingSubmitRef` flag to submit when FINAL arrives.

### STT Pre-warming

To avoid lag on first spacebar press, STT is pre-warmed on component mount:

```typescript
useEffect(() => {
  if (supported) prewarmSTT();
}, [supported]);
```

This loads the Whisper model in the background before the user presses spacebar.

### Transcript Processing

1. **Normalization**: Fixes common STT errors
   - "1:20 BPM" → "120 BPM"
   - "1:00 bpm" → "100 bpm"

2. **Async Submission**: For native STT, transcript is submitted when FINAL event arrives
   - `pendingSubmitRef` tracks whether we're waiting to submit
   - Prevents race condition between key release and transcription

### Voice Command Matching

Uses flexible matching for STT variations:
- `matchesAnySTT()` handles punctuation/whitespace differences
- BPM intents use keyword detection ("bpm" + "up/increase/raise")
- Time signatures support multiple formats ("4/4", "4:4", "4 4", "four four")

## Replay System

### From unsureSelection State

Users can replay grooves after audition completes:

- **Replay All**: "play them again" - restarts full A→B→C audition
- **Replay One**: "play A again", "play B again", "play C again"

### replayingOne State

- Plays the selected groove for 16 bars
- Transitions to feedback state when complete
- User can select during replay to go directly to jamming

## Voice Intent Types

### Core Intents
- `wake`, `new_session`, `stop`
- `groove_request`, `select_groove`, `barge_in`

### Selection Intents
Selection phrases in `aliases.ts` support many variations:
- Direct: "a", "b", "c", "first", "second", "third"
- Formal: "option a", "groove a", "select a"
- Conversational: "let's go with the first one", "go with b", "letter c"
- No-apostrophe variants: "lets go with a" (for STT compatibility)
- STT homophones: "hey/eh/ay" → A, "be/bee" → B, "see/sea" → C

### Tempo Intents
- `tempo_up` - "speed up", "faster"
- `tempo_down` - "slow down", "slower"

### Discovery Intents
- `more_options` - "more options", "play more like this"

### Replay Intents
- `replay_all` - "play them again"
- `replay_a` - "play A again", "replay the first one"
- `replay_b` - "play B again", "replay the second one"
- `replay_c` - "play C again", "replay the third one"

## Context Structure

```typescript
{
  // Voice state
  lastUtterance: string,
  animalLine: string,                    // Last spoken response from Animal

  // Session state
  sessionId: string | null,
  requestPrompt: string | null,
  tempoBpm: number,
  sessionTempo: number,                  // Track overall session tempo

  // Candidate/audition state
  candidates: Candidate[] | null,
  auditionIndex: number,                 // 0=A, 1=B, 2=C
  barsRemaining: number,
  auditionBars: number,                  // bars per groove (default 25)
  excludedGrooveIds: number[],           // IDs to exclude from future searches

  // Selection state
  selectedGroove: GrooveId | null,
  unsureCount: number,
  uiFallbackEnabled: boolean,

  // Clarification state
  pendingFilter: GrooveFilter | null,
  clarifyingField: 'bpm' | 'powerHand' | null,

  // Loop state
  loopBarsPlayed: number,

  // Error state
  error: string | null,

  // Narration state
  narrationPending: boolean,

  // Search log state (for debugging/display)
  searchLog: SearchLogData | null,

  // Preloaded search results (computed during audition)
  preloadedSearches: PreloadedSearches | null,
}
```

## UI Elements

### Feedback Buttons (feedback state)
- "speed up" - sends `TEMPO_UP`
- "slow down" - sends `TEMPO_DOWN`
- "more options" - sends `MORE_OPTIONS`
- "play more like this" - sends `MORE_OPTIONS`

### Replay Buttons (unsureSelection state)
- "play them again" - sends `REPLAY_ALL`
- "play A again" - sends `REPLAY_ONE` with groove A
- "play B again" - sends `REPLAY_ONE` with groove B
- "play C again" - sends `REPLAY_ONE` with groove C

### Custom Request Input
- Works for groove requests in `waitingForRequest`
- Works for clarification answers in `clarifying`

## Important Patterns

### 1. Adding New Voice Commands

1. Add phrases to `intentRouter.ts`
2. Add intent type to IntentType union
3. Add state validity to INTENT_VALID_STATES
4. Handle intent in AppShell's handleIntent function
5. Add event/transitions to machine

### 2. LLM Usage (Narration Only)

- **Only** the narrationActor uses LLM
- 600ms timeout with fallback to response bank
- Requires Ollama with phi3:mini model
- Controlled via VITE_NARRATION_ENABLED env var
- Graceful degradation if unavailable

**Caching Policy**: Only successful LLM responses are cached. Fallback responses from `responseBank.ts` are NEVER cached - they are freshly randomized each time to keep Animal's responses dynamic and varied.

### 3. Actors vs Actions

- **Actions**: Synchronous context updates (in machine)
- **Actors**: Async operations, timers, external calls (invoked by machine)

## Development Commands

```bash
npm run dev           # Browser dev server (http://localhost:5173)
npm run electron:dev  # Electron dev mode (recommended for full features)
npm run build         # Production build
npm run electron:build # Electron production build
npm run lint          # Run ESLint
```

**Note**: Use `electron:dev` for testing voice features - native STT only works in Electron.

## Environment Variables

Create `.env` file:

```env
VITE_OLLAMA_BASE_URL=http://localhost:11434
VITE_NARRATION_ENABLED=true
```

## Common Tasks

### Modify State Transitions
→ Edit `src/machine/animalMachine.ts`

### Add Guard Logic
→ Add function to `src/machine/guards.ts`
→ Reference in machine's `guards` config

### Add Action
→ Add function to `src/machine/actions.ts`
→ Reference in machine's `actions` config

### Add New Actor
→ Create in `src/actors/`
→ Invoke in machine state with `invoke` config
→ Handle DONE/ERROR events

### Update UI
→ Edit components in `src/ui/panels/`
→ Read state via `snapshot.value` and `snapshot.context`
→ Send events via `send()`

### Add Clarification Field
→ Update guards to check for new required field
→ Add speaking substate for clarification prompt
→ Update `CLARIFY_ANSWER` handler in actions

### Add New Tempo Command
→ Add phrases to intentRouter
→ Add new event to machine
→ Update `sessionTempo` in action

## Testing the Application

### Basic Flow
1. Click "animal" (wake)
2. Click "start a new session"
3. Click groove request (e.g., "play a chill rock beat at 120 BPM right hand lead")
4. Watch A→B→C audition (4 bars each)
5. Click "first" or "A" to select
6. Groove loops in jamming state

### Clarification Flow
1. Start session
2. Say "play a funky beat" (missing BPM and power_hand)
3. Animal asks for tempo
4. Say "120 BPM"
5. Animal asks for power hand
6. Say "right hand"
7. Search proceeds

### Feedback Flow
1. During jamming, click BARGE_IN
2. Animal asks for feedback
3. Try "speed up" or "slow down"
4. Try "more options" for new grooves

### Replay Flow
1. After audition completes (unsureSelection)
2. Click "play them again" for full replay
3. Or click "play B again" to hear just groove B

## Animal's Personality

Animal is a **sweet, soft-spoken drummer dude** everyone loves. He's a pro who can play anything. Key traits:

- Says "dude" and "bro" often in his voice lines
- Casual and friendly tone
- Encouraging and supportive
- Never robotic or formal

All voice lines in `responseBank.ts` should reflect this personality.

## Design Principles

1. **Machine as Spine** - State machine is the source of truth
2. **Pure Core** - Machine logic is deterministic
3. **Actors for Effects** - All side effects in actors
4. **Thin UI** - No business logic in components
5. **One LLM Actor** - Only narration uses LLM
6. **Graceful Fallbacks** - Works without external dependencies
7. **Progressive Disclosure** - Ask for info only when needed (clarification)

## Edge Cases Handled

- Wake before session → goes to listening
- New session from any state → resets and starts
- Selection during audition → immediate jamming
- Selection during replayingOne → immediate jamming
- Unclear utterances x2 → fallback buttons
- 200 bars in jamming → auto-stop (safety)
- STOP from anywhere → reset to idleArmed
- BARGE_IN ("pause") from any session state → feedback state
- Missing BPM/power_hand → clarification loop
- "More options" → excludes previous grooves from search

## Dependencies

- **vite** - Build tool
- **react 18** - UI framework
- **typescript** - Type safety
- **xstate v5** - State machines
- **@xstate/react** - React integration

## External Dependencies (Optional)

- **Ollama + phi3:mini** - For LLM narration (gracefully degrades if unavailable)

## When Working on This Project

1. **Always read the machine definition first** to understand state flow
2. **Check types.ts** for event and context structure
3. **UI changes should be presentational only** - business logic goes in machine
4. **New features** should start with machine design, then implementation
5. **Guards should be pure functions** - no side effects
6. **Actions should be synchronous** - async goes in actors
7. **Test state transitions** using the development UI panels

## File Organization

- Pure logic → machine/
- Side effects → actors/
- Input processing → voice/
- Presentation → ui/
- Utilities → util/
- Runtime setup → runtime/

## Current Status

### Core Features
- ✅ XState v5 machine with hierarchical states
- ✅ Voice intent routing with flexible STT matching
- ✅ Groove search and audition flow (A/B/C selection)
- ✅ LLM narration with fallbacks (Ollama phi3:mini)
- ✅ Required field validation (BPM, power_hand)
- ✅ Clarification flow for missing fields
- ✅ Session tempo tracking and adjustment
- ✅ Replay functionality (all/single groove)
- ✅ "More options" with proper exclusion (no duplicates)
- ✅ Preloaded search results for instant response

### Voice & STT
- ✅ Electron app with native Whisper STT (offline, high-quality)
- ✅ Push-to-talk with spacebar hotkey
- ✅ Async submit flow (waits for FINAL transcript)
- ✅ STT pre-warming for fast first response
- ✅ STT homophones for A/B/C ("hey"→A, "see"→C, etc.)
- ✅ BARGE_IN ("pause") works from any session state
- ✅ Request tempo phrases ("what tempo", "current bpm")

### UI
- ✅ Production view with animated 3D nebula
- ✅ Chat history panels (user + Animal messages)
- ✅ Tab-switchable Dev/Production views
- ✅ Scrollable chat panels (no page growth)
- ✅ Animal personality voice lines (dude/bro style)

### Integrations
- ✅ Virtual MIDI output for DAW integration
- ✅ Python subprocess management (Whisper, MIDI)
- ✅ ElevenLabs TTS for Animal's voice
