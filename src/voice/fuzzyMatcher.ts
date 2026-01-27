/**
 * Fuzzy intent matching for voice commands
 * Uses keyword-based matching when exact phrases don't match
 */

import type { IntentType } from './intentRouter';

// Keyword sets for each intent - words that indicate this intent
const INTENT_KEYWORDS: Partial<Record<IntentType, string[]>> = {
  wake: ['animal', 'hey', 'yo', 'wake'],
  new_session: ['new', 'session', 'start', 'begin'],
  stop: ['stop', 'reset', 'cancel', 'quit', 'end'],
  barge_in: ['pause', 'hold', 'wait'],
  select_a: ['a', 'first', 'one'],
  select_b: ['b', 'second', 'two'],
  select_c: ['c', 'third', 'three'],
  tempo_up: ['speed', 'faster', 'up', 'tempo', 'quicker'],
  tempo_down: ['slow', 'slower', 'down', 'tempo'],
  bpm_up: ['bpm', 'up', 'higher', 'increase'],
  bpm_down: ['bpm', 'down', 'lower', 'decrease'],
  more_options: ['more', 'options', 'similar', 'like', 'another', 'different'],
  replay_all: ['replay', 'again', 'repeat', 'all', 'them'],
  select_jam_mode: ['jam', 'jamming', 'play', 'groove', 'jim', 'jimming'],
  select_write_mode: ['write', 'writing', 'workshop', 'project', 'compose', 'create'],
};

// Human-readable suggestions for each intent
const INTENT_SUGGESTIONS: Partial<Record<IntentType, string>> = {
  wake: 'Say "Animal" to wake me up',
  new_session: 'Say "Let\'s jam" to start a session',
  select_a: 'Say "A" or "first" to pick groove A',
  select_b: 'Say "B" or "second" to pick groove B',
  select_c: 'Say "C" or "third" to pick groove C',
  more_options: 'Say "more options" for different grooves',
  tempo_up: 'Say "speed up" to increase tempo',
  tempo_down: 'Say "slow down" to decrease tempo',
  bpm_up: 'Say "increase BPM" to search faster grooves',
  bpm_down: 'Say "decrease BPM" to search slower grooves',
  replay_all: 'Say "play them again" to replay all',
  barge_in: 'Say "pause" to stop and give feedback',
  select_jam_mode: 'Say "let\'s jam" for jam mode',
  select_write_mode: 'Say "let\'s write" for project mode',
};

// Valid intents for each state
const STATE_VALID_INTENTS: Record<string, IntentType[]> = {
  'idleArmed': ['wake'],
  'idleListening': ['new_session', 'stop'],
  'waitingForMode': ['select_jam_mode', 'select_write_mode', 'stop'],
  'sessionActive.waitingForRequest': ['barge_in', 'stop', 'adjust_query_bpm', 'set_query_bpm'],
  'sessionActive.auditioning': ['select_a', 'select_b', 'select_c', 'barge_in', 'stop'],
  'sessionActive.unsureSelection': ['select_a', 'select_b', 'select_c', 'more_options', 'replay_all', 'bpm_up', 'bpm_down', 'barge_in', 'stop'],
  'sessionActive.jamming': ['tempo_up', 'tempo_down', 'barge_in', 'stop'],
  'sessionActive.feedback': ['more_options', 'tempo_up', 'tempo_down', 'bpm_up', 'bpm_down', 'select_a', 'select_b', 'select_c', 'stop'],
};

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/[.,!?;:'"]/g, '').replace(/\s+/g, ' ').trim();
}

function getStateString(stateValue: any): string {
  if (typeof stateValue === 'string') return stateValue;
  if (typeof stateValue === 'object' && stateValue !== null) {
    // Handle XState v5 state value format
    const keys = Object.keys(stateValue);
    if (keys.length === 0) return '';
    const key = keys[0];
    const nested = stateValue[key];
    if (typeof nested === 'string') return `${key}.${nested}`;
    if (typeof nested === 'object') return `${key}.${getStateString(nested)}`;
    return key;
  }
  return '';
}

function getValidIntentsForState(stateString: string): IntentType[] {
  // Try exact match first
  if (STATE_VALID_INTENTS[stateString]) {
    return STATE_VALID_INTENTS[stateString];
  }

  // Try partial match (e.g., 'sessionActive.feedback' matches 'sessionActive.feedback.speaking')
  for (const [key, intents] of Object.entries(STATE_VALID_INTENTS)) {
    if (stateString.startsWith(key)) {
      return intents;
    }
  }

  // Fallback: allow stop from anywhere
  return ['stop'];
}

export interface FuzzyMatchResult {
  intent: IntentType | 'unknown';
  confidence: number;
  matchedKeywords: string[];
  suggestions: string[];
}

/**
 * Attempt to fuzzy match an utterance to a valid intent for the current state
 */
export function fuzzyMatch(text: string, stateValue: any): FuzzyMatchResult {
  const normalized = normalizeText(text);
  const words = new Set(normalized.split(/\s+/));
  const stateString = getStateString(stateValue);
  const validIntents = getValidIntentsForState(stateString);

  const scores: Array<{ intent: IntentType; score: number; matched: string[] }> = [];

  for (const intent of validIntents) {
    const keywords = INTENT_KEYWORDS[intent] || [];
    if (keywords.length === 0) continue;

    const matchedKeywords = keywords.filter(kw => {
      // Exact word match
      if (words.has(kw)) return true;
      // Word contains keyword or keyword contains word (for short words)
      return [...words].some(w =>
        (w.length > 2 && w.includes(kw)) ||
        (kw.length > 2 && kw.includes(w))
      );
    });

    if (matchedKeywords.length > 0) {
      // Score based on percentage of keywords matched
      const score = matchedKeywords.length / keywords.length;
      scores.push({ intent, score, matched: matchedKeywords });
    }
  }

  // Sort by score descending
  scores.sort((a, b) => b.score - a.score);

  // If we have a confident match (>= 40% of keywords)
  if (scores.length > 0 && scores[0].score >= 0.4) {
    return {
      intent: scores[0].intent,
      confidence: scores[0].score,
      matchedKeywords: scores[0].matched,
      suggestions: [],
    };
  }

  // No confident match - return suggestions for valid intents
  const suggestions = validIntents
    .filter(i => INTENT_SUGGESTIONS[i])
    .slice(0, 3)
    .map(i => INTENT_SUGGESTIONS[i]!);

  return {
    intent: 'unknown',
    confidence: 0,
    matchedKeywords: [],
    suggestions,
  };
}

/**
 * Get suggestions for what the user can say in the current state
 */
export function getSuggestionsForState(stateValue: any): string[] {
  const stateString = getStateString(stateValue);
  const validIntents = getValidIntentsForState(stateString);

  return validIntents
    .filter(i => INTENT_SUGGESTIONS[i])
    .slice(0, 4)
    .map(i => INTENT_SUGGESTIONS[i]!);
}
