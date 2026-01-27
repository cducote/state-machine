/**
 * Core Type Definitions for AnimalAI State Machine
 *
 * These types define the shape of context and events used throughout
 * the state machine. Keep them pure and free of implementation details.
 */

import type { SearchLogData, GrooveFilter } from '../database/types';

// ============================================================================
// CANDIDATE TYPES
// ============================================================================

export type GrooveId = 'A' | 'B' | 'C';

export interface Candidate {
  id: GrooveId;
  title: string;
  description: string;
  /** Absolute path to the MIDI file for Logic Pro import */
  localPath?: string;
  /** BPM of the groove */
  bpm?: number;
  /** Database record ID (for exclusion list) */
  recordId?: number;
  /** Pack ID for note remapping */
  packId?: string;
  /** Pack name for note remapping */
  packName?: string;
}

// ============================================================================
// PRELOADED SEARCH TYPES
// ============================================================================

export interface PreloadedSearch {
  candidates: Candidate[];
  searchLog: SearchLogData;
}

export interface PreloadedSearches {
  moreOptions: PreloadedSearch | null;
  bpmUp: PreloadedSearch | null;
  bpmDown: PreloadedSearch | null;
}

// ============================================================================
// LOGIC PRO TYPES
// ============================================================================

export interface LogicProState {
  isConnected: boolean;
  isPlaying: boolean;
  currentBar: number;
  currentBeat: number;
  tempo: number;
  loadedGrooves: {
    A: string | null;
    B: string | null;
    C: string | null;
  };
}

export interface LogicProConfig {
  barPositions: [number, number, number];
  barsPerGroove: number;
  enabled: boolean;
}

// ============================================================================
// VIRTUAL MIDI TYPES
// ============================================================================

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
  error: string | null;
}

export interface VirtualMidiConfig {
  enabled: boolean;
  pythonPath: string;
  controllerPath: string;
  midiOutputPort?: string;
  barsPerGroove: number;
}

// ============================================================================
// NARRATION TYPES
// ============================================================================

export type NarrationKind =
  | 'wake'
  | 'askVibe'
  | 'auditionIntro'
  | 'unsure'
  | 'fallback'
  | 'jamming'
  | 'bargeIn'
  | 'sessionEnd'
  | 'candidateCallout'
  | 'auditionComplete'
  | 'feedback'
  | 'clarifyBpm'
  | 'clarifyPowerHand'
  | 'clarifyBoth'
  | 'replayAll'
  | 'replayOne'
  | 'tempoUp'
  | 'tempoDown'
  | 'moreOptions'
  | 'moreOptionsIntro';

export interface NarrationRequest {
  kind: NarrationKind;
  candidates?: Candidate[];
  selectedGroove?: GrooveId | null;
  tempoBpm?: number;
}

// ============================================================================
// CHAT HISTORY TYPES
// ============================================================================

export interface ChatMessage {
  text: string;
  timestamp: number;
}

// ============================================================================
// CONTEXT DEFINITION
// ============================================================================

export interface AnimalContext {
  // Voice state
  lastUtterance: string;
  animalLine: string; // Last spoken response from Animal

  // Chat history (for production UI)
  userChatHistory: ChatMessage[];
  animalChatHistory: ChatMessage[];

  // Session state
  sessionId: string | null;
  requestPrompt: string | null;
  tempoBpm: number;
  sessionTempo: number; // Track overall session tempo (can be adjusted)

  // Candidate/audition state
  candidates: Candidate[] | null;
  auditionIndex: number; // 0=A, 1=B, 2=C
  barsRemaining: number;
  auditionBars: number; // bars per groove (default 4)
  excludedGrooveIds: number[]; // Groove IDs to exclude from future searches

  // Selection state
  selectedGroove: GrooveId | null;
  unsureCount: number;
  uiFallbackEnabled: boolean;

  // Clarification state
  pendingFilter: GrooveFilter | null; // Filter being built during clarification
  clarifyingField: 'bpm' | 'powerHand' | null; // Which field we're clarifying

  // Loop state
  loopBarsPlayed: number;

  // Error state
  error: string | null;

  // Narration state
  narrationPending: boolean;

  // Search log state (for debugging/display)
  searchLog: SearchLogData | null;

  // Preloaded search results (computed during audition for faster response)
  preloadedSearches: PreloadedSearches | null;

  // Logic Pro integration state
  logicPro: LogicProState | null;
  logicProError: string | null;
  logicProConfig: LogicProConfig;

  // Virtual MIDI integration state
  virtualMidi: VirtualMidiState;
  virtualMidiConfig: VirtualMidiConfig;

  // Intent tracking
  missedIntentCount: number; // Track consecutive misunderstood requests

  // Mode selection
  mode: 'jam' | 'write' | null; // Current mode (jam or write/project)
}

// ============================================================================
// EVENT DEFINITIONS
// ============================================================================

export type AnimalEvent =
  // Voice events
  | { type: 'VOICE_UTTERANCE'; text: string }
  | { type: 'WAKE' }
  | { type: 'NEW_SESSION' }
  | { type: 'END_SESSION' }
  | { type: 'SUBMIT_REQUEST'; prompt: string }
  | { type: 'SELECT_GROOVE'; groove: GrooveId }
  | { type: 'UNCLEAR_UTTERANCE'; suggestions?: string[] }
  | { type: 'FALLBACK_SELECT'; groove: GrooveId }

  // Clarification events
  | { type: 'NEEDS_CLARIFICATION'; filter: GrooveFilter; missing: ('bpm' | 'powerHand')[] }
  | { type: 'CLARIFY_ANSWER'; text: string }

  // Control events
  | { type: 'BARGE_IN' }
  | { type: 'STOP' }

  // Replay events
  | { type: 'REPLAY_ALL' }
  | { type: 'REPLAY_ONE'; groove: GrooveId }

  // Feedback events
  | { type: 'TEMPO_UP' }
  | { type: 'TEMPO_DOWN' }
  | { type: 'REQUEST_TEMPO' }
  | { type: 'SET_TEMPO'; bpm: number }
  | { type: 'ADJUST_QUERY_BPM'; delta: number }
  | { type: 'SET_QUERY_BPM'; bpm: number }
  | { type: 'BPM_UP' }
  | { type: 'BPM_DOWN' }
  | { type: 'MORE_OPTIONS' }
  | { type: 'MORE_LIKE_GROOVE'; groove: GrooveId }
  | { type: 'FEEDBACK_RESPONSE'; text: string }

  // Mode selection events
  | { type: 'SELECT_JAM_MODE' }
  | { type: 'SELECT_WRITE_MODE' }

  // Internal events (from actors)
  | { type: 'LOOKUP_DONE'; candidates: Candidate[] }
  | { type: 'LOOKUP_ERROR'; error: string }
  | { type: 'TICK_BAR' }
  | { type: 'AUDITION_NEXT' }
  | { type: 'AUDITION_COMPLETE' }
  | { type: 'ANNOUNCE_DONE' }

  // Narration events
  | { type: 'NARRATION_READY'; line: string }
  | { type: 'NARRATION_ERROR'; error: string }

  // Logic Pro events
  | { type: 'LOGIC_PRO_CONNECTED' }
  | { type: 'LOGIC_PRO_DISCONNECTED'; error?: string }
  | { type: 'LOGIC_PRO_GROOVES_LOADED' }
  | { type: 'LOGIC_PRO_LOAD_ERROR'; error: string }
  | { type: 'LOGIC_PRO_ERROR'; error: string }
  | { type: 'AUDITION_GROOVE_STARTED'; groove: GrooveId }
  | { type: 'REPLAY_COMPLETE' }

  // Virtual MIDI events
  | { type: 'VIRTUAL_MIDI_CONNECTED' }
  | { type: 'VIRTUAL_MIDI_DISCONNECTED'; error?: string }
  | { type: 'VIRTUAL_MIDI_LOADED' }
  | { type: 'VIRTUAL_MIDI_LOAD_ERROR'; error: string }
  | { type: 'MIDI_ERROR'; error: string }

  // Status/info events
  | { type: 'WHERE_ARE_WE' };

// ============================================================================
// INITIAL CONTEXT
// ============================================================================

export const initialContext: AnimalContext = {
  lastUtterance: '',
  animalLine: '',
  userChatHistory: [],
  animalChatHistory: [],
  sessionId: null,
  requestPrompt: null,
  tempoBpm: 120,
  sessionTempo: 120,
  candidates: null,
  auditionIndex: 0,
  barsRemaining: 0,
  auditionBars: 25, // 25 bars × 400ms = 10 seconds per groove
  excludedGrooveIds: [],
  selectedGroove: null,
  unsureCount: 0,
  uiFallbackEnabled: false,
  pendingFilter: null,
  clarifyingField: null,
  loopBarsPlayed: 0,
  error: null,
  narrationPending: false,
  searchLog: null,
  preloadedSearches: null,
  // Logic Pro state
  logicPro: null,
  logicProError: null,
  logicProConfig: {
    barPositions: [1, 9, 17],
    barsPerGroove: 8,
    enabled: false, // Disabled by default, enable when Logic Pro is available
  },
  // Virtual MIDI state
  virtualMidi: {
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
    error: null,
  },
  virtualMidiConfig: {
    // @ts-ignore - Vite env vars
    enabled: typeof import.meta !== 'undefined' && import.meta.env?.VITE_VIRTUAL_MIDI_ENABLED === 'true',
    pythonPath: './_logic-automation/venv/bin/python3',
    controllerPath: './_logic-automation/virtual_midi_controller.py',
    // @ts-ignore - Vite env vars
    midiOutputPort: typeof import.meta !== 'undefined' ? import.meta.env?.VITE_MIDI_OUTPUT_PORT : undefined,
    barsPerGroove: 8,
  },
  // Intent tracking
  missedIntentCount: 0,
  // Mode selection
  mode: null,
};

// Debug: Log initial config
console.log('[Types] Initial virtualMidiConfig:', {
  // @ts-ignore
  envVar: typeof import.meta !== 'undefined' ? import.meta.env?.VITE_VIRTUAL_MIDI_ENABLED : 'import.meta undefined',
  enabled: initialContext.virtualMidiConfig.enabled,
});

// ============================================================================
// TYPE GUARDS
// ============================================================================

export function isGrooveId(value: string): value is GrooveId {
  return value === 'A' || value === 'B' || value === 'C';
}
