/**
 * Intent Router - Maps utterances to intents/events
 * 
 * This is a simple rule-based router (no NLP).
 * It uses explicit phrase lists and alias maps for matching.
 * 
 * Designed to be easily extensible by adding phrases to the arrays.
 */

import type { GrooveId } from '../machine/types';
import { SELECT_A_PHRASES, SELECT_B_PHRASES, SELECT_C_PHRASES } from './aliases';

// ============================================================================
// TYPES
// ============================================================================

export type IntentType = 
  | 'wake'
  | 'new_session'
  | 'end_session'
  | 'stop'
  | 'barge_in'
  | 'request_prompt'
  | 'select_a'
  | 'select_b'
  | 'select_c'
  | 'unclear'
  | 'unknown';

export interface RouteResult {
  intent: IntentType;
  originalText: string;
  confidence: 'exact' | 'alias' | 'pattern' | 'none';
  blocked: boolean;
  blockedReason?: string;
  suggestedEvent?: string;
  groove?: GrooveId;
}

// ============================================================================
// PHRASE LISTS - Add phrases here to extend recognition
// ============================================================================

const WAKE_PHRASES = [
  'animal',
  'hey animal',
  'yo animal',
  'yo'
];

const NEW_SESSION_PHRASES = [
  'start a new session',
  'new session',
  'new sesh',
  'start session',
  'begin session',
  'lets jam',
  "let's jam",
  "let's go",
  'start',
];

const END_SESSION_PHRASES = [
  'end session',
  'stop session',
  'done',
  'quit',
  'bye',
  'goodbye',
  'end',
  "i'm done",
];

const STOP_PHRASES = [
  'stop',
  'stop everything',
  'reset',
  'cancel',
];

const BARGE_IN_PHRASES = [
  'pause',
  'hold on',
  'wait',
  'barge in',
  'interrupt',
  'hold up',
];

// Phrases that simulate unclear/garbled speech
const UNCLEAR_PHRASES = [
  'gibberish',
  'unclear',
  'mumble',
  '...',
  'asdfasdf',
  'huh',
  'umm',
];

// ============================================================================
// STATE VALIDITY MAPS - Which intents are valid in which states
// ============================================================================

// States where each intent is valid
const INTENT_VALID_STATES: Record<IntentType, string[]> = {
  wake: ['idleArmed'],
  new_session: ['idleArmed', 'idleListening', 'sessionActive', 'sessionActive.askingVibe', 'sessionActive.waitingForRequest', 'sessionActive.jamming'],
  end_session: ['idleListening', 'sessionActive', 'sessionActive.askingVibe', 'sessionActive.waitingForRequest', 'sessionActive.lookingUpGrooves', 'sessionActive.announceAudition', 'sessionActive.auditioning', 'sessionActive.unsureSelection', 'sessionActive.jamming'],
  stop: ['*'], // Always valid (global)
  barge_in: ['sessionActive.auditioning', 'sessionActive.jamming'],
  request_prompt: ['sessionActive.waitingForRequest'],
  select_a: ['sessionActive.auditioning', 'sessionActive.unsureSelection'],
  select_b: ['sessionActive.auditioning', 'sessionActive.unsureSelection'],
  select_c: ['sessionActive.auditioning', 'sessionActive.unsureSelection'],
  unclear: ['sessionActive.auditioning', 'sessionActive.unsureSelection'],
  unknown: [], // Never explicitly valid
};

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

function normalize(text: string): string {
  return text.toLowerCase().trim();
}

function matchesAny(text: string, phrases: string[]): boolean {
  const normalized = normalize(text);
  return phrases.some(phrase => normalize(phrase) === normalized);
}

function looksLikeGrooveRequest(text: string): boolean {
  // A groove request typically contains words like: play, beat, groove, BPM, tempo
  const normalized = normalize(text);
  const requestIndicators = ['play', 'beat', 'groove', 'bpm', 'tempo', 'style', 'funk', 'rock', 'jazz', 'chill', 'fast', 'slow'];
  const matchCount = requestIndicators.filter(word => normalized.includes(word)).length;
  // If it has 2+ indicators and is reasonably long, it's probably a request
  return matchCount >= 2 && normalized.length > 15;
}

/**
 * Get the current state name in a format suitable for checking
 * Handles hierarchical states like "sessionActive.auditioning"
 */
function getStateString(stateValue: any): string {
  if (typeof stateValue === 'string') {
    return stateValue;
  }
  if (typeof stateValue === 'object') {
    // Handle hierarchical state like { sessionActive: 'auditioning' }
    const keys = Object.keys(stateValue);
    if (keys.length > 0) {
      const parent = keys[0];
      const child = stateValue[parent];
      if (typeof child === 'string') {
        return `${parent}.${child}`;
      }
      // Nested further
      return `${parent}.${getStateString(child)}`;
    }
  }
  return 'unknown';
}

function isIntentValidInState(intent: IntentType, stateValue: any): boolean {
  const validStates = INTENT_VALID_STATES[intent];
  if (validStates.includes('*')) return true;
  
  const stateString = getStateString(stateValue);
  
  // Check exact match
  if (validStates.includes(stateString)) return true;
  
  // Check parent state match (e.g., 'sessionActive' matches 'sessionActive.auditioning')
  const parentState = stateString.split('.')[0];
  if (validStates.includes(parentState)) return true;
  
  return false;
}

// ============================================================================
// MAIN ROUTER FUNCTION
// ============================================================================

/**
 * Route an utterance to an intent
 * 
 * @param text - The spoken text (simulated via button click)
 * @param stateValue - Current machine state value (from state.value)
 * @param context - Current machine context (optional, for future use)
 * @returns RouteResult with intent and validity info
 */
export function routeUtterance(
  text: string,
  stateValue: any,
  _context?: any // Reserved for future use (e.g., context-aware routing)
): RouteResult {
  // normalized is used by matchesAny internally
  
  // Try to match in order of specificity
  let intent: IntentType = 'unknown';
  let confidence: RouteResult['confidence'] = 'none';
  
  // 1. Wake word
  if (matchesAny(text, WAKE_PHRASES)) {
    intent = 'wake';
    confidence = 'exact';
  }
  // 2. Session control
  else if (matchesAny(text, NEW_SESSION_PHRASES)) {
    intent = 'new_session';
    confidence = 'exact';
  }
  else if (matchesAny(text, END_SESSION_PHRASES)) {
    intent = 'end_session';
    confidence = 'exact';
  }
  else if (matchesAny(text, STOP_PHRASES)) {
    intent = 'stop';
    confidence = 'exact';
  }
  else if (matchesAny(text, BARGE_IN_PHRASES)) {
    intent = 'barge_in';
    confidence = 'exact';
  }
  // 3. Selection
  else if (matchesAny(text, SELECT_A_PHRASES)) {
    intent = 'select_a';
    confidence = 'alias';
  }
  else if (matchesAny(text, SELECT_B_PHRASES)) {
    intent = 'select_b';
    confidence = 'alias';
  }
  else if (matchesAny(text, SELECT_C_PHRASES)) {
    intent = 'select_c';
    confidence = 'alias';
  }
  // 4. Unclear/garbled
  else if (matchesAny(text, UNCLEAR_PHRASES)) {
    intent = 'unclear';
    confidence = 'exact';
  }
  // 5. Check if it looks like a groove request (pattern match)
  else if (looksLikeGrooveRequest(text)) {
    intent = 'request_prompt';
    confidence = 'pattern';
  }
  
  // Check if intent is valid in current state
  const isValid = isIntentValidInState(intent, stateValue);
  const stateString = getStateString(stateValue);
  
  // Map intent to suggested event
  const eventMap: Record<IntentType, string> = {
    wake: 'WAKE',
    new_session: 'NEW_SESSION',
    end_session: 'END_SESSION',
    stop: 'STOP',
    barge_in: 'BARGE_IN',
    request_prompt: 'SUBMIT_REQUEST',
    select_a: 'SELECT_GROOVE',
    select_b: 'SELECT_GROOVE',
    select_c: 'SELECT_GROOVE',
    unclear: 'UNCLEAR_UTTERANCE',
    unknown: '',
  };
  
  return {
    intent,
    originalText: text,
    confidence,
    blocked: !isValid && intent !== 'unknown',
    blockedReason: !isValid && intent !== 'unknown' 
      ? `Intent "${intent}" not valid in state "${stateString}"`
      : undefined,
    suggestedEvent: eventMap[intent] || undefined,
  };
}

/**
 * Get the groove letter from a selection intent
 */
export function getGrooveFromIntent(intent: IntentType): GrooveId | null {
  if (intent === 'select_a') return 'A';
  if (intent === 'select_b') return 'B';
  if (intent === 'select_c') return 'C';
  return null;
}

// ============================================================================
// EXPORTS
// ============================================================================

export {
  WAKE_PHRASES,
  NEW_SESSION_PHRASES,
  END_SESSION_PHRASES,
  STOP_PHRASES,
  BARGE_IN_PHRASES,
  UNCLEAR_PHRASES,
};
