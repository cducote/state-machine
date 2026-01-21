/**
 * Voice Aliases - Selection phrase mappings
 * 
 * Maps various spoken phrases to groove selections (A, B, C).
 * Keep this separate from the router for easy extension.
 */

import type { GrooveId } from '../machine/types';

// ============================================================================
// SELECTION ALIASES
// ============================================================================

export const SELECT_A_PHRASES: string[] = [
  'a',
  'groove a',
  'first',
  'the first one',
  'first one',
  'option a',
  'select a',
  'select groove a',
  'pick a',
  'choose a',
  'i like a',
  'i want a',
  'number one',
  'the a one',
];

export const SELECT_B_PHRASES: string[] = [
  'b',
  'groove b',
  'second',
  'the second one',
  'second one',
  'option b',
  'select b',
  'select groove b',
  'pick b',
  'choose b',
  'i like b',
  'i want b',
  'number two',
  'the b one',
];

export const SELECT_C_PHRASES: string[] = [
  'c',
  'groove c',
  'third',
  'the third one',
  'third one',
  'option c',
  'select c',
  'select groove c',
  'pick c',
  'choose c',
  'i like c',
  'i want c',
  'number three',
  'the c one',
];

// ============================================================================
// ALIAS LOOKUP
// ============================================================================

/**
 * Get groove ID from a selection phrase
 */
export function getGrooveFromPhrase(phrase: string): GrooveId | null {
  const normalized = phrase.toLowerCase().trim();
  
  if (SELECT_A_PHRASES.some(p => p.toLowerCase() === normalized)) return 'A';
  if (SELECT_B_PHRASES.some(p => p.toLowerCase() === normalized)) return 'B';
  if (SELECT_C_PHRASES.some(p => p.toLowerCase() === normalized)) return 'C';
  
  return null;
}

/**
 * Check if a phrase is a selection alias
 */
export function isSelectionPhrase(phrase: string): boolean {
  return getGrooveFromPhrase(phrase) !== null;
}

/**
 * Get all selection phrases for a groove
 */
export function getPhrasesForGroove(groove: GrooveId): string[] {
  switch (groove) {
    case 'A': return SELECT_A_PHRASES;
    case 'B': return SELECT_B_PHRASES;
    case 'C': return SELECT_C_PHRASES;
  }
}
