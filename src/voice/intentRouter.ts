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
  | 'tempo_up'
  | 'tempo_down'
  | 'bpm_up'
  | 'bpm_down'
  | 'request_tempo'
  | 'set_tempo'
  | 'more_options'
  | 'more_like_a'
  | 'more_like_b'
  | 'more_like_c'
  | 'replay_all'
  | 'replay_a'
  | 'replay_b'
  | 'replay_c'
  | 'unclear'
  | 'unknown';

export interface RouteResult {
  intent: IntentType;
  originalText: string;
  tempoValue?: number; // For set_tempo intent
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

// Tempo adjustment phrases
const TEMPO_UP_PHRASES = [
  'speed up',
  'faster',
  'up the tempo',
  'increase tempo',
  'pick it up',
  'quicker',
  'tempo up',
];

const TEMPO_DOWN_PHRASES = [
  'slow down',
  'slower',
  'drop the tempo',
  'decrease tempo',
  'bring it down',
  'tempo down',
];

// Request current tempo phrases
// IMPORTANT: Be specific! Short phrases like "tempo" can match groove requests
const REQUEST_TEMPO_PHRASES = [
  'current tempo',
  "what's the tempo",
  'whats the tempo',
  'what is the tempo',
  'what tempo',
  'tell me the tempo',
  'what tempo is it',
  'what tempo are we at',
  'what bpm is it',
  "what's the bpm",
  'whats the bpm',
  'what bpm',
  'current bpm',
  'what bpm are we at',
  'tempo please',
  'the tempo',
];

// BPM search adjustment phrases (different from tempo - adjusts the search filter)
const BPM_UP_PHRASES = [
  'up the bpm',
  'higher bpm',
  'faster bpm',
  'increase bpm',
  'increase the bpm',
  'raise the bpm',
  'raise bpm',
  'try faster',
  'go faster',
  'bump up the bpm',
  'bump the bpm',
  'more bpm',
];

const BPM_DOWN_PHRASES = [
  'lower the bpm',
  'lower bpm',
  'down the bpm',
  'slower bpm',
  'decrease bpm',
  'decrease the bpm',
  'reduce the bpm',
  'reduce bpm',
  'try slower',
  'go slower',
  'drop the bpm',
  'drop bpm',
  'less bpm',
];

// More options phrases
const MORE_OPTIONS_PHRASES = [
  'more options',
  'more like this',
  'play more like this',
  'more like that',
  'similar grooves',
  'try again',
  'find more',
  'different options',
  'show me more',
  'something similar',
  'like this one',
];

// Replay phrases
const REPLAY_ALL_PHRASES = [
  'play them again',
  'replay all',
  'again',
  'one more time',
  'play all again',
  'repeat',
];

const REPLAY_A_PHRASES = [
  'play a again',
  'replay a',
  'a again',
  'first one again',
  'repeat a',
];

const REPLAY_B_PHRASES = [
  'play b again',
  'replay b',
  'b again',
  'second one again',
  'repeat b',
];

const REPLAY_C_PHRASES = [
  'play c again',
  'replay c',
  'c again',
  'third one again',
  'repeat c',
];

// "More like" phrases - request more grooves similar to a specific candidate
const MORE_LIKE_A_PHRASES = [
  'more like a',
  'more like groove a',
  'show me more like a',
  'show me more like groove a',
  'find more like a',
  'find more like groove a',
  'similar to a',
  'similar to groove a',
  'more like the first one',
  'show me more like the first one',
  'find more similar to a',
  'more like groove 1',
  'more like option a',
  'similar to the first one',
  'find more like the first',
  'more similar to a',
];

const MORE_LIKE_B_PHRASES = [
  'more like b',
  'more like groove b',
  'show me more like b',
  'show me more like groove b',
  'find more like b',
  'find more like groove b',
  'similar to b',
  'similar to groove b',
  'more like the second one',
  'show me more like the second one',
  'find more similar to b',
  'more like groove 2',
  'more like option b',
  'similar to the second one',
  'find more like the second',
  'more similar to b',
];

const MORE_LIKE_C_PHRASES = [
  'more like c',
  'more like groove c',
  'show me more like c',
  'show me more like groove c',
  'find more like c',
  'find more like groove c',
  'similar to c',
  'similar to groove c',
  'more like the third one',
  'show me more like the third one',
  'find more similar to c',
  'more like groove 3',
  'more like option c',
  'similar to the third one',
  'find more like the third',
  'more similar to c',
];

// ============================================================================
// STATE VALIDITY MAPS - Which intents are valid in which states
// ============================================================================

// States where each intent is valid
const INTENT_VALID_STATES: Record<IntentType, string[]> = {
  wake: ['idleArmed', 'idleListening', 'error'],  // Allow wake from more states
  new_session: ['idleArmed', 'idleListening', 'sessionActive', 'sessionActive.askingVibe', 'sessionActive.waitingForRequest', 'sessionActive.jamming', 'sessionActive.feedback'],
  end_session: ['idleListening', 'sessionActive', 'sessionActive.askingVibe', 'sessionActive.waitingForRequest', 'sessionActive.lookingUpGrooves', 'sessionActive.announceAudition', 'sessionActive.auditioning', 'sessionActive.unsureSelection', 'sessionActive.jamming', 'sessionActive.feedback'],
  stop: ['*'], // Always valid (global)
  barge_in: ['sessionActive'], // Valid from any session substate
  request_prompt: ['sessionActive.waitingForRequest', 'sessionActive.feedback', 'sessionActive.clarifying', 'sessionActive.unsureSelection'],
  select_a: ['sessionActive.auditioning', 'sessionActive.unsureSelection', 'sessionActive.replayingOne', 'sessionActive.feedback'],
  select_b: ['sessionActive.auditioning', 'sessionActive.unsureSelection', 'sessionActive.replayingOne', 'sessionActive.feedback'],
  select_c: ['sessionActive.auditioning', 'sessionActive.unsureSelection', 'sessionActive.replayingOne', 'sessionActive.feedback'],
  tempo_up: ['sessionActive.jamming', 'sessionActive.feedback'],
  tempo_down: ['sessionActive.jamming', 'sessionActive.feedback'],
  request_tempo: ['sessionActive.jamming', 'sessionActive.feedback'],
  set_tempo: ['sessionActive.jamming', 'sessionActive.feedback'],
  bpm_up: ['sessionActive.unsureSelection', 'sessionActive.feedback'],
  bpm_down: ['sessionActive.unsureSelection', 'sessionActive.feedback'],
  more_options: ['sessionActive.feedback', 'sessionActive.unsureSelection'],
  replay_all: ['sessionActive.unsureSelection'],
  replay_a: ['sessionActive.unsureSelection'],
  replay_b: ['sessionActive.unsureSelection'],
  replay_c: ['sessionActive.unsureSelection'],
  more_like_a: ['sessionActive.unsureSelection', 'sessionActive.feedback'],
  more_like_b: ['sessionActive.unsureSelection', 'sessionActive.feedback'],
  more_like_c: ['sessionActive.unsureSelection', 'sessionActive.feedback'],
  unclear: ['sessionActive.auditioning', 'sessionActive.unsureSelection'],
  unknown: [], // Never explicitly valid
};

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

function normalize(text: string): string {
  return text.toLowerCase().trim();
}

// Normalize for STT - remove punctuation and extra whitespace
function normalizeForSTT(text: string): string {
  return text
    .toLowerCase()
    .replace(/[.,!?;:'"]/g, '') // Remove punctuation
    .replace(/\s+/g, ' ')       // Normalize whitespace
    .trim();
}

// More flexible matching for STT - handles punctuation and partial matches
function matchesAnySTT(text: string, phrases: string[]): boolean {
  const normalized = normalizeForSTT(text);
  return phrases.some(phrase => {
    const normalizedPhrase = normalizeForSTT(phrase);
    // Skip empty phrases (e.g., '...' becomes '' after punctuation removal)
    if (!normalizedPhrase) return false;
    // Exact match after normalization
    if (normalized === normalizedPhrase) return true;
    // Text starts with phrase (e.g., "animal please" matches "animal")
    if (normalized.startsWith(normalizedPhrase + ' ')) return true;
    return false;
  });
}

// Check for BPM adjustment intent using keyword patterns
function isBpmUpIntent(text: string): boolean {
  const normalized = normalize(text);
  // Must mention BPM and have an "up" indicator
  const hasBpm = /\bbpm\b/.test(normalized);
  const hasUpIndicator = /\b(up|increase|raise|higher|faster|more|bump)\b/.test(normalized);
  return hasBpm && hasUpIndicator;
}

function isBpmDownIntent(text: string): boolean {
  const normalized = normalize(text);
  // Must mention BPM and have a "down" indicator
  const hasBpm = /\bbpm\b/.test(normalized);
  const hasDownIndicator = /\b(down|decrease|reduce|lower|slower|less|drop)\b/.test(normalized);
  return hasBpm && hasDownIndicator;
}

/**
 * Extract tempo value from "set tempo to X" style commands
 * Returns the BPM number or null if not a set tempo command
 *
 * IMPORTANT: Must be specific to avoid matching groove requests like "play at 120 bpm"
 */
export function extractSetTempo(text: string): number | null {
  // Only match explicit tempo-setting commands, NOT general groove requests
  // Must have a "set/change/make" verb to distinguish from groove requests
  const patterns = [
    /set\s+(?:the\s+)?tempo\s+(?:to\s+)?(\d{2,3})/i,
    /set\s+(?:the\s+)?bpm\s+(?:to\s+)?(\d{2,3})/i,
    /set\s+(?:it\s+)?to\s+(\d{2,3})\s*(?:bpm)?$/i,  // "set it to 140" at end of string
    /change\s+(?:the\s+)?tempo\s+to\s+(\d{2,3})/i,
    /change\s+(?:it\s+)?to\s+(\d{2,3})\s*(?:bpm)?$/i,
    /make\s+it\s+(\d{2,3})\s*(?:bpm)?$/i,  // "make it 140" at end of string
    /tempo\s+to\s+(\d{2,3})/i,  // "tempo to 140" - explicit "to"
    /^(\d{2,3})\s*bpm$/i,  // Just "140 bpm" alone (nothing else)
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      const bpm = parseInt(match[1], 10);
      // Validate BPM range (60-220)
      if (bpm >= 60 && bpm <= 220) {
        return bpm;
      }
    }
  }

  return null;
}

function looksLikeGrooveRequest(text: string): boolean {
  // A groove request typically contains BPM + power hand, or multiple groove-related words
  const normalized = normalize(text);

  // Check for explicit BPM pattern (e.g., "120 BPM", "at 110", "around 100", or bare "110")
  const hasBpmPattern = /\d{2,3}\s*bpm|\bat\s*\d{2,3}\b|\baround\s*\d{2,3}\b/i.test(text);
  const hasBareBpm = /\b([6-9]\d|1\d{2}|2[0-1]\d|220)\b/.test(text); // 60-220 range

  // Check for power hand indicators
  const powerHandIndicators = ['ride', 'hi-hat', 'hihat', 'hats', 'hat', 'kick', 'snare', 'tom', 'crash', 'china'];
  const hasPowerHand = powerHandIndicators.some(word => normalized.includes(word));

  // Check for time signature pattern (e.g., "4/4", "4:4", "3/4")
  const hasTimeSig = /\b\d[\/:](?:\d{1,2})\b/.test(text);

  // Check for modification verbs
  const hasModificationVerb = /\b(change|try|switch|make it|set|use)\b/i.test(text);

  // If it has BPM + power hand, it's definitely a groove request
  if ((hasBpmPattern || hasBareBpm) && hasPowerHand) {
    return true;
  }

  // If it has a time signature (modification), it's a groove request
  if (hasTimeSig) {
    return true;
  }

  // If it has a modification verb + any groove indicator, it's a modification request
  const grooveIndicators = [...powerHandIndicators, 'bpm', 'tempo', 'time', 'signature', 'funk', 'rock', 'jazz', 'blues', 'metal', 'pop', 'latin', 'swing', 'shuffle', 'straight'];
  if (hasModificationVerb && grooveIndicators.some(word => normalized.includes(word))) {
    return true;
  }

  // Check for other groove-related words
  const requestIndicators = ['play', 'beat', 'groove', 'bpm', 'tempo', 'style', 'funk', 'rock', 'jazz', 'chill', 'fast', 'slow', 'verse', 'chorus', 'fill', 'intro', 'outro'];
  const matchCount = requestIndicators.filter(word => normalized.includes(word)).length;

  // If it has 2+ indicators and is reasonably long, it's probably a request
  // Also accept if it has bare BPM + one indicator
  if (matchCount >= 2 && normalized.length > 10) {
    return true;
  }
  if (hasBareBpm && matchCount >= 1) {
    return true;
  }

  return false;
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

  // 1. Wake word (use STT-flexible matching)
  if (matchesAnySTT(text, WAKE_PHRASES)) {
    intent = 'wake';
    confidence = 'exact';
  }
  // 2. Selection - MUST be checked before NEW_SESSION to handle
  // "let's go with the first one" vs "let's go" collision
  else if (matchesAnySTT(text, SELECT_A_PHRASES)) {
    intent = 'select_a';
    confidence = 'alias';
  }
  else if (matchesAnySTT(text, SELECT_B_PHRASES)) {
    intent = 'select_b';
    confidence = 'alias';
  }
  else if (matchesAnySTT(text, SELECT_C_PHRASES)) {
    intent = 'select_c';
    confidence = 'alias';
  }
  // 3. Session control (use STT-flexible matching)
  else if (matchesAnySTT(text, NEW_SESSION_PHRASES)) {
    intent = 'new_session';
    confidence = 'exact';
  }
  else if (matchesAnySTT(text, END_SESSION_PHRASES)) {
    intent = 'end_session';
    confidence = 'exact';
  }
  else if (matchesAnySTT(text, STOP_PHRASES)) {
    intent = 'stop';
    confidence = 'exact';
  }
  else if (matchesAnySTT(text, BARGE_IN_PHRASES)) {
    intent = 'barge_in';
    confidence = 'exact';
  }
  // 4. Tempo adjustment (during jamming)
  else if (matchesAnySTT(text, TEMPO_UP_PHRASES)) {
    intent = 'tempo_up';
    confidence = 'exact';
  }
  else if (matchesAnySTT(text, TEMPO_DOWN_PHRASES)) {
    intent = 'tempo_down';
    confidence = 'exact';
  }
  // 4a. Request current tempo
  else if (matchesAnySTT(text, REQUEST_TEMPO_PHRASES)) {
    intent = 'request_tempo';
    confidence = 'exact';
  }
  // 4b. Set specific tempo - "set tempo to 142", "tempo 142", "142 bpm"
  else if (extractSetTempo(text) !== null) {
    intent = 'set_tempo';
    confidence = 'pattern';
  }
  // 4c. BPM search adjustment (during selection/feedback) - use flexible matching
  else if (matchesAnySTT(text, BPM_UP_PHRASES) || isBpmUpIntent(text)) {
    intent = 'bpm_up';
    confidence = 'pattern';
  }
  else if (matchesAnySTT(text, BPM_DOWN_PHRASES) || isBpmDownIntent(text)) {
    intent = 'bpm_down';
    confidence = 'pattern';
  }
  // 5. "More like" specific groove (must check before generic more_options)
  else if (matchesAnySTT(text, MORE_LIKE_A_PHRASES)) {
    intent = 'more_like_a';
    confidence = 'exact';
  }
  else if (matchesAnySTT(text, MORE_LIKE_B_PHRASES)) {
    intent = 'more_like_b';
    confidence = 'exact';
  }
  else if (matchesAnySTT(text, MORE_LIKE_C_PHRASES)) {
    intent = 'more_like_c';
    confidence = 'exact';
  }
  // 6. More options (generic - any similar grooves)
  else if (matchesAnySTT(text, MORE_OPTIONS_PHRASES)) {
    intent = 'more_options';
    confidence = 'exact';
  }
  // 7. Replay
  else if (matchesAnySTT(text, REPLAY_ALL_PHRASES)) {
    intent = 'replay_all';
    confidence = 'exact';
  }
  else if (matchesAnySTT(text, REPLAY_A_PHRASES)) {
    intent = 'replay_a';
    confidence = 'exact';
  }
  else if (matchesAnySTT(text, REPLAY_B_PHRASES)) {
    intent = 'replay_b';
    confidence = 'exact';
  }
  else if (matchesAnySTT(text, REPLAY_C_PHRASES)) {
    intent = 'replay_c';
    confidence = 'exact';
  }
  // 8. Unclear/garbled
  else if (matchesAnySTT(text, UNCLEAR_PHRASES)) {
    intent = 'unclear';
    confidence = 'exact';
  }
  // 9. Check if it looks like a groove request (pattern match)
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
    tempo_up: 'TEMPO_UP',
    tempo_down: 'TEMPO_DOWN',
    request_tempo: 'REQUEST_TEMPO',
    set_tempo: 'SET_TEMPO',
    bpm_up: 'BPM_UP',
    bpm_down: 'BPM_DOWN',
    more_options: 'MORE_OPTIONS',
    replay_all: 'REPLAY_ALL',
    replay_a: 'REPLAY_ONE',
    replay_b: 'REPLAY_ONE',
    replay_c: 'REPLAY_ONE',
    more_like_a: 'MORE_LIKE_GROOVE',
    more_like_b: 'MORE_LIKE_GROOVE',
    more_like_c: 'MORE_LIKE_GROOVE',
    unclear: 'UNCLEAR_UTTERANCE',
    unknown: '',
  };
  
  // Extract tempo value if this is a set_tempo intent
  const tempoValue = intent === 'set_tempo' ? extractSetTempo(text) ?? undefined : undefined;

  return {
    intent,
    originalText: text,
    confidence,
    blocked: !isValid && intent !== 'unknown',
    blockedReason: !isValid && intent !== 'unknown'
      ? `Intent "${intent}" not valid in state "${stateString}"`
      : undefined,
    suggestedEvent: eventMap[intent] || undefined,
    tempoValue,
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

/**
 * Get the groove letter from a replay intent
 */
export function getGrooveFromReplayIntent(intent: IntentType): GrooveId | null {
  if (intent === 'replay_a') return 'A';
  if (intent === 'replay_b') return 'B';
  if (intent === 'replay_c') return 'C';
  return null;
}

/**
 * Get the groove letter from a "more like" intent
 */
export function getGrooveFromMoreLikeIntent(intent: IntentType): GrooveId | null {
  if (intent === 'more_like_a') return 'A';
  if (intent === 'more_like_b') return 'B';
  if (intent === 'more_like_c') return 'C';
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
