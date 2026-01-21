/**
 * Core Type Definitions for AnimalAI State Machine
 * 
 * These types define the shape of context and events used throughout
 * the state machine. Keep them pure and free of implementation details.
 */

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
  | 'candidateCallout';

export interface NarrationRequest {
  kind: NarrationKind;
  candidates?: Candidate[];
  selectedGroove?: GrooveId | null;
  tempoBpm?: number;
}

// ============================================================================
// CONTEXT DEFINITION
// ============================================================================

export interface AnimalContext {
  // Voice state
  lastUtterance: string;
  animalLine: string; // Last spoken response from Animal
  
  // Session state
  sessionId: string | null;
  requestPrompt: string | null;
  tempoBpm: number;
  
  // Candidate/audition state
  candidates: Candidate[] | null;
  auditionIndex: number; // 0=A, 1=B, 2=C
  barsRemaining: number;
  auditionBars: number; // bars per groove (default 4)
  
  // Selection state
  selectedGroove: GrooveId | null;
  unsureCount: number;
  uiFallbackEnabled: boolean;
  
  // Loop state
  loopBarsPlayed: number;
  
  // Error state
  error: string | null;
  
  // Narration state
  narrationPending: boolean;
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
  
  // Control events
  | { type: 'BARGE_IN' }
  | { type: 'STOP' }
  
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
  sessionId: null,
  requestPrompt: null,
  tempoBpm: 120,
  candidates: null,
  auditionIndex: 0,
  barsRemaining: 0,
  auditionBars: 4,
  selectedGroove: null,
  unsureCount: 0,
  uiFallbackEnabled: false,
  loopBarsPlayed: 0,
  error: null,
  narrationPending: false,
};

// ============================================================================
// TYPE GUARDS
// ============================================================================

export function isGrooveId(value: string): value is GrooveId {
  return value === 'A' || value === 'B' || value === 'C';
}
