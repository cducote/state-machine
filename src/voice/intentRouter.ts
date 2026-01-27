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
  | 'where_are_we'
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
  | 'adjust_query_bpm'
  | 'set_query_bpm'
  | 'select_jam_mode'
  | 'select_write_mode'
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
  bpmAdjustment?: { type: 'delta' | 'absolute'; value: number }; // For adjust_query_bpm / set_query_bpm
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

const WHERE_ARE_WE_PHRASES = [
  'where are we',
  'where are we at',
  "what's happening",
  'what now',
  'what can i do',
  'what can i say',
  'help',
  'status',
];

const NEW_SESSION_PHRASES = [
  'start a new session',
  'new session',
  'new sesh',
  'start session',
  'begin session',
  "let's go",
  'start',
  // Note: "let's jam" moved to JAM_MODE_PHRASES for proper mode selection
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
  'i want more like this',
  'gimme more like this',
  'give me more like this',
  'want more like this',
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

const JAM_MODE_PHRASES = [
  'jam', 'lets jam', "let's jam", 'jam today', 'jamming today',
  'lets play', "let's play", 'play some grooves', 'groove time',
  'i wanna jam', 'wanna jam', 'jam session', 'lets groove',
  // STT often transcribes "jam" as "jim"
  'jim', 'lets jim', "let's jim", 'jim today', 'jimming today',
  'i wanna jim', 'wanna jim', 'jim session',
];

const WRITE_MODE_PHRASES = [
  'write', 'lets write', "let's write", 'writing today', 'writing',
  'workshop', 'workshop ideas', 'workshop some ideas',
  'work on a project', 'project mode', 'create', 'compose',
  'write something', 'i want to write',
];

// ============================================================================
// STATE VALIDITY MAPS - Which intents are valid in which states
// ============================================================================

// States where each intent is valid
const INTENT_VALID_STATES: Record<IntentType, string[]> = {
  wake: ['idleArmed', 'idleListening', 'error'],  // Allow wake from more states
  where_are_we: ['*'],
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
  adjust_query_bpm: ['sessionActive.waitingForRequest', 'sessionActive.unsureSelection', 'sessionActive.feedback'],
  set_query_bpm: ['sessionActive.waitingForRequest', 'sessionActive.unsureSelection', 'sessionActive.feedback'],
  select_jam_mode: ['waitingForMode'],
  select_write_mode: ['waitingForMode'],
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
    .replace(/[''`]/g, '')      // Remove all apostrophe variants (smart quotes too)
    .replace(/[.,!?;:""\u2018\u2019\u201C\u201D]/g, '') // Remove punctuation + smart quotes
    .replace(/\s+/g, ' ')       // Normalize whitespace
    .trim();
}

// More flexible matching for STT - handles punctuation and substring matches
function matchesAnySTT(text: string, phrases: string[]): boolean {
  const normalized = normalizeForSTT(text);
  const words = normalized.split(/\s+/);

  return phrases.some(phrase => {
    const normalizedPhrase = normalizeForSTT(phrase);
    if (!normalizedPhrase) return false;

    // Exact match
    if (normalized === normalizedPhrase) return true;

    // Phrase appears as complete substring with word boundaries
    const phraseWords = normalizedPhrase.split(/\s+/);

    // Check if all phrase words appear consecutively in text
    for (let i = 0; i <= words.length - phraseWords.length; i++) {
      const slice = words.slice(i, i + phraseWords.length);
      if (slice.every((w, j) => w === phraseWords[j])) {
        return true;
      }
    }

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

/**
 * Extract BPM adjustment from voice command
 * Supports both delta ("increase BPM by 20") and absolute ("set query BPM to 165")
 */
export function extractBpmAdjustment(text: string): { type: 'delta' | 'absolute'; value: number } | null {
  const normalized = text.toLowerCase().trim();

  // "Set query BPM to 165" or "Set BPM to 165"
  const setMatch = normalized.match(/set\s+(?:query\s+)?bpm\s+to\s+(\d{2,3})/);
  if (setMatch) {
    const bpm = parseInt(setMatch[1], 10);
    if (bpm >= 60 && bpm <= 220) {
      return { type: 'absolute', value: bpm };
    }
  }

  // "Increase BPM by 20" or "Increase BPM 20"
  const incMatch = normalized.match(/increase\s+bpm\s*(?:by\s+)?(\d{1,2})/);
  if (incMatch) {
    return { type: 'delta', value: parseInt(incMatch[1], 10) };
  }

  // "Decrease BPM by 20"
  const decMatch = normalized.match(/decrease\s+bpm\s*(?:by\s+)?(\d{1,2})/);
  if (decMatch) {
    return { type: 'delta', value: -parseInt(decMatch[1], 10) };
  }

  // Simple forms with default delta of 10
  if (/\bincrease\s+bpm\b/.test(normalized)) return { type: 'delta', value: 10 };
  if (/\bdecrease\s+bpm\b/.test(normalized)) return { type: 'delta', value: -10 };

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
  // 1b. Where are we (help/status) - check early
  else if (matchesAnySTT(text, WHERE_ARE_WE_PHRASES)) {
    intent = 'where_are_we';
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
  // 3a. Mode selection (jam vs write)
  else if (matchesAnySTT(text, JAM_MODE_PHRASES)) {
    intent = 'select_jam_mode';
    confidence = 'exact';
  }
  else if (matchesAnySTT(text, WRITE_MODE_PHRASES)) {
    intent = 'select_write_mode';
    confidence = 'exact';
  }
  // 3b. BPM adjustment (query adjustment) - check before general BPM intents
  else if (extractBpmAdjustment(text) !== null) {
    const adjustment = extractBpmAdjustment(text)!;
    if (adjustment.type === 'absolute') {
      intent = 'set_query_bpm';
    } else {
      intent = 'adjust_query_bpm';
    }
    confidence = 'pattern';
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
    where_are_we: 'WHERE_ARE_WE',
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
    adjust_query_bpm: 'ADJUST_QUERY_BPM',
    set_query_bpm: 'SET_QUERY_BPM',
    select_jam_mode: 'SELECT_JAM_MODE',
    select_write_mode: 'SELECT_WRITE_MODE',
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

  // Extract BPM adjustment if this is a query BPM intent
  const bpmAdjustment = (intent === 'adjust_query_bpm' || intent === 'set_query_bpm')
    ? extractBpmAdjustment(text) ?? undefined
    : undefined;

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
    bpmAdjustment,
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
// PROGRESSIVE MATCHING SYSTEM
// Always produces a response - never leaves user hanging
// ============================================================================

// Keyword-intent mappings for fuzzy matching (fast lookup)
const INTENT_KEYWORD_MAP: Record<string, IntentType[]> = {
  'jam': ['select_jam_mode', 'new_session'],
  'jamming': ['select_jam_mode', 'new_session'],
  'jim': ['select_jam_mode', 'new_session'],  // STT mishears "jam" as "jim"
  'jimming': ['select_jam_mode', 'new_session'],
  'play': ['select_jam_mode', 'new_session', 'replay_all'],
  'groove': ['select_jam_mode', 'request_prompt'],
  'write': ['select_write_mode'],
  'workshop': ['select_write_mode'],
  'project': ['select_write_mode'],
  'compose': ['select_write_mode'],
  'stop': ['stop', 'barge_in'],
  'pause': ['barge_in'],
  'wait': ['barge_in'],
  'hold': ['barge_in'],
  'first': ['select_a', 'replay_a'],
  'second': ['select_b', 'replay_b'],
  'third': ['select_c', 'replay_c'],
  'one': ['select_a'],
  'two': ['select_b'],
  'three': ['select_c'],
  'a': ['select_a', 'replay_a', 'more_like_a'],
  'b': ['select_b', 'replay_b', 'more_like_b'],
  'c': ['select_c', 'replay_c', 'more_like_c'],
  // STT homophones for A/B/C
  'hey': ['select_a'],
  'ay': ['select_a'],
  'eh': ['select_a'],
  'be': ['select_b'],
  'bee': ['select_b'],
  'see': ['select_c'],
  'sea': ['select_c'],
  'faster': ['tempo_up', 'bpm_up'],
  'speed': ['tempo_up', 'bpm_up'],
  'slower': ['tempo_down', 'bpm_down'],
  'slow': ['tempo_down', 'bpm_down'],
  'more': ['more_options'],
  'similar': ['more_options'],
  'options': ['more_options'],
  'again': ['replay_all'],
  'replay': ['replay_all', 'replay_a', 'replay_b', 'replay_c'],
  'repeat': ['replay_all'],
  'bpm': ['bpm_up', 'bpm_down', 'adjust_query_bpm', 'set_query_bpm'],
  'tempo': ['tempo_up', 'tempo_down', 'set_tempo'],
  'increase': ['tempo_up', 'bpm_up', 'adjust_query_bpm'],
  'decrease': ['tempo_down', 'bpm_down', 'adjust_query_bpm'],
};

// Human-readable descriptions for intents (for clarification)
const INTENT_DESCRIPTIONS: Partial<Record<IntentType, string>> = {
  select_jam_mode: 'start jamming',
  select_write_mode: 'work on a project',
  new_session: 'start a new session',
  stop: 'stop everything',
  barge_in: 'pause',
  select_a: 'pick groove A',
  select_b: 'pick groove B',
  select_c: 'pick groove C',
  more_options: 'hear more grooves',
  tempo_up: 'speed up',
  tempo_down: 'slow down',
  replay_all: 'replay all grooves',
};

/**
 * Progressive matching - tries multiple strategies to find intent
 * Returns the best match with confidence level
 */
export function progressiveMatch(
  text: string,
  stateValue: any,
  _context?: any
): { intent: IntentType; confidence: number; method: string } {
  const normalized = normalizeForSTT(text);
  const words = normalized.split(/\s+/).filter(w => w.length > 0);
  const stateString = getStateString(stateValue);

  // Get valid intents for current state
  const validIntents = Object.entries(INTENT_VALID_STATES)
    .filter(([_, states]) =>
      states.includes('*') ||
      states.some(s => stateString.startsWith(s) || stateString.includes(s))
    )
    .map(([intent]) => intent as IntentType);

  // PASS 1: Single keyword match (fastest)
  for (const word of words) {
    const possibleIntents = INTENT_KEYWORD_MAP[word];
    if (possibleIntents) {
      for (const intent of possibleIntents) {
        if (validIntents.includes(intent)) {
          return { intent, confidence: 0.7, method: 'keyword' };
        }
      }
    }
  }

  // PASS 2: Partial word match (handles typos/truncation)
  for (const word of words) {
    if (word.length < 3) continue;
    for (const [keyword, intents] of Object.entries(INTENT_KEYWORD_MAP)) {
      if (keyword.startsWith(word) || word.startsWith(keyword)) {
        for (const intent of intents) {
          if (validIntents.includes(intent)) {
            return { intent, confidence: 0.5, method: 'partial' };
          }
        }
      }
    }
  }

  // PASS 3: Multi-word context scoring
  const intentScores = new Map<IntentType, number>();
  for (const word of words) {
    const possibleIntents = INTENT_KEYWORD_MAP[word];
    if (possibleIntents) {
      for (const intent of possibleIntents) {
        if (validIntents.includes(intent)) {
          intentScores.set(intent, (intentScores.get(intent) || 0) + 1);
        }
      }
    }
  }

  if (intentScores.size > 0) {
    const best = [...intentScores.entries()].sort((a, b) => b[1] - a[1])[0];
    if (best[1] >= 1) {
      return { intent: best[0], confidence: 0.4, method: 'scored' };
    }
  }

  return { intent: 'unknown', confidence: 0, method: 'none' };
}

/**
 * Generate a clarifying question using words from the user's input
 */
export function generateClarifyingQuestion(
  text: string,
  stateValue: any
): { question: string; possibleIntents: string[] } {
  const normalized = normalizeForSTT(text);
  const words = normalized.split(/\s+/).filter(w => w.length > 1);
  const stateString = getStateString(stateValue);

  // Find which intents might be relevant based on keywords
  const possibleIntents: IntentType[] = [];
  for (const word of words) {
    const intents = INTENT_KEYWORD_MAP[word];
    if (intents) {
      possibleIntents.push(...intents);
    }
  }

  // Get valid intents for this state
  const validIntents = Object.entries(INTENT_VALID_STATES)
    .filter(([_, states]) =>
      states.includes('*') ||
      states.some(s => stateString.startsWith(s) || stateString.includes(s))
    )
    .map(([intent]) => intent as IntentType);

  // Filter to valid intents only
  const relevantIntents = [...new Set(possibleIntents)].filter(i => validIntents.includes(i));

  // Build clarifying question
  const keyWordsUsed = words.slice(0, 3).join(' ');
  const intentDescriptions = relevantIntents
    .slice(0, 2)
    .map(i => INTENT_DESCRIPTIONS[i])
    .filter(Boolean);

  let question: string;
  if (intentDescriptions.length > 0) {
    question = `Sounds like you want to ${intentDescriptions.join(' or ')}, dude. Is that right?`;
  } else if (keyWordsUsed) {
    question = `I heard "${keyWordsUsed}" but I'm not sure what you mean, bro. Can you try again?`;
  } else {
    question = `Didn't catch that, dude. Try again?`;
  }

  return {
    question,
    possibleIntents: relevantIntents.map(i => INTENT_DESCRIPTIONS[i] || i).filter(Boolean) as string[],
  };
}

/**
 * Get suggestions for what the user can say in the current state
 */
export function getStateSuggestions(stateValue: any): string[] {
  const stateString = getStateString(stateValue);

  const suggestions: Record<string, string[]> = {
    'idleArmed': ['Say "Animal" to wake me up'],
    'idleListening': ['Say "let\'s jam" to start'],
    'waitingForMode': ['Say "jam" or "write"'],
    'sessionActive.waitingForRequest': ['Tell me what groove you want', 'Say "pause" to stop'],
    'sessionActive.auditioning': ['Say "A", "B", or "C" to pick one', 'Say "pause" to stop'],
    'sessionActive.unsureSelection': ['Say "A", "B", or "C"', 'Say "more options"', 'Say "play them again"'],
    'sessionActive.jamming': ['Say "pause" for feedback', 'Say "speed up" or "slow down"'],
    'sessionActive.feedback': ['Say "more options"', 'Say "speed up" or "slow down"', 'Pick A, B, or C'],
  };

  // Find matching state
  for (const [state, suggs] of Object.entries(suggestions)) {
    if (stateString.includes(state) || stateString.startsWith(state)) {
      return suggs;
    }
  }

  return ['Try saying what you want to do'];
}

// ============================================================================
// EXPORTS
// ============================================================================

export {
  WAKE_PHRASES,
  WHERE_ARE_WE_PHRASES,
  NEW_SESSION_PHRASES,
  END_SESSION_PHRASES,
  STOP_PHRASES,
  BARGE_IN_PHRASES,
  UNCLEAR_PHRASES,
};
