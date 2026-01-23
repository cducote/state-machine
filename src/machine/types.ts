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
  | 'moreOptions';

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
  | { type: 'UNCLEAR_UTTERANCE' }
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
  | { type: 'BPM_UP' }
  | { type: 'BPM_DOWN' }
  | { type: 'MORE_OPTIONS' }
  | { type: 'FEEDBACK_RESPONSE'; text: string }

  // Internal events (from actors)
  | { type: 'LOOKUP_DONE'; candidates: Candidate[] }
  | { type: 'LOOKUP_ERROR'; error: string }
  | { type: 'TICK_BAR' }
  | { type: 'AUDITION_NEXT' }
  | { type: 'AUDITION_COMPLETE' }
  | { type: 'ANNOUNCE_DONE' }

  // Narration events
  | { type: 'NARRATION_READY'; line: string }
  | { type: 'NARRATION_ERROR'; error: string };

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
};

// ============================================================================
// TYPE GUARDS
// ============================================================================

export function isGrooveId(value: string): value is GrooveId {
  return value === 'A' || value === 'B' || value === 'C';
}
