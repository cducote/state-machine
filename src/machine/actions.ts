/**
 * Action Functions for AnimalAI State Machine
 * 
 * Actions are functions that produce side effects or context updates.
 * They run on state entry, exit, or during transitions.
 * 
 * This module exports both the raw action implementations and
 * the XState-compatible action objects.
 */

import { assign } from 'xstate';
import type { AnimalContext, AnimalEvent, GrooveId } from './types';
import { initialContext } from './types';
import { pickRandom } from '../util/random';
import {
  wakeLines,
  askVibeLines,
  auditionIntroLines,
  unsureLines,
  fallbackEnabledLines,
  jammingLines,
  bargeInLines,
  sessionEndLines,
} from '../voice/responseBank';

// ============================================================================
// CONTEXT UPDATE HELPERS (Pure)
// ============================================================================

export function generateSessionId(): string {
  return `session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

// ============================================================================
// NARRATION LINE ACTIONS
// ============================================================================

export const setWakeLine = assign({
  animalLine: () => pickRandom(wakeLines),
});

export const setAskVibeLine = assign({
  animalLine: () => pickRandom(askVibeLines),
});

export const setAuditionIntroLine = assign({
  animalLine: () => pickRandom(auditionIntroLines),
});

export const setUnsureLine = assign({
  animalLine: () => pickRandom(unsureLines),
});

export const setFallbackLine = assign({
  animalLine: () => pickRandom(fallbackEnabledLines),
  uiFallbackEnabled: true,
});

export const setJammingLine = assign({
  animalLine: () => pickRandom(jammingLines),
});

export const setBargeInLine = assign({
  animalLine: () => pickRandom(bargeInLines),
});

export const setSessionEndLine = assign({
  animalLine: () => pickRandom(sessionEndLines),
});

export const clearAnimalLine = assign({
  animalLine: '',
});

export const setNarrationLine = assign({
  animalLine: ({ event }: any) => {
    // XState v5 promise actors return output in event.output
    if (event.output && event.output.line) {
      console.log('[Action] setNarrationLine:', event.output.line);
      return event.output.line;
    }
    // Fallback for NARRATION_READY event (if used directly)
    if (event.type === 'NARRATION_READY' && event.line) {
      return event.line;
    }
    console.log('[Action] setNarrationLine: no line found in event', event);
    return '';
  },
  narrationPending: false,
});

// ============================================================================
// SESSION MANAGEMENT ACTIONS
// ============================================================================

export const initSession = assign({
  sessionId: () => generateSessionId(),
  requestPrompt: null,
  candidates: null,
  selectedGroove: null,
  auditionIndex: 0,
  barsRemaining: 0,
  unsureCount: 0,
  uiFallbackEnabled: false,
  loopBarsPlayed: 0,
  error: null,
  narrationPending: false,
});

export const storeUtterance = assign({
  lastUtterance: ({ event }: { event: AnimalEvent }) => {
    if (event.type === 'VOICE_UTTERANCE') return event.text;
    return '';
  },
});

export const storeRequestPrompt = assign({
  requestPrompt: ({ event }: { event: AnimalEvent }) => {
    if (event.type === 'SUBMIT_REQUEST') return event.prompt;
    return null;
  },
});

// ============================================================================
// CANDIDATE/AUDITION ACTIONS
// ============================================================================

export const storeCandidates = assign({
  candidates: ({ event }: any) => {
    if ('output' in event && event.output) return event.output;
    if ('candidates' in event) return event.candidates;
    return null;
  },
});

export const initAudition = assign({
  auditionIndex: 0,
  barsRemaining: ({ context }: { context: AnimalContext }) => context.auditionBars,
  selectedGroove: null,
});

export const decrementBars = assign({
  barsRemaining: ({ context }: { context: AnimalContext }) => 
    Math.max(0, context.barsRemaining - 1),
});

export const nextGroove = assign({
  auditionIndex: ({ context }: { context: AnimalContext }) => context.auditionIndex + 1,
  barsRemaining: ({ context }: { context: AnimalContext }) => context.auditionBars,
});

// ============================================================================
// SELECTION ACTIONS
// ============================================================================

export const selectGroove = assign({
  selectedGroove: ({ event }: { event: AnimalEvent }): GrooveId | null => {
    if (event.type === 'SELECT_GROOVE') return event.groove;
    if (event.type === 'FALLBACK_SELECT') return event.groove;
    return null;
  },
  loopBarsPlayed: 0,
});

export const incrementUnsure = assign({
  unsureCount: ({ context }: { context: AnimalContext }) => context.unsureCount + 1,
});

export const enableFallback = assign({
  uiFallbackEnabled: true,
});

// ============================================================================
// LOOP MANAGEMENT ACTIONS
// ============================================================================

export const incrementLoopBars = assign({
  loopBarsPlayed: ({ context }: { context: AnimalContext }) => context.loopBarsPlayed + 1,
});

export const resetLoopBars = assign({
  loopBarsPlayed: 0,
});

// ============================================================================
// PLAYBACK CONTROL ACTIONS
// ============================================================================

export const stopPlayback = assign({
  auditionIndex: 0,
  barsRemaining: 0,
  loopBarsPlayed: 0,
});

// ============================================================================
// RESET ACTIONS
// ============================================================================

export const resetContext = assign(initialContext);

// ============================================================================
// ERROR HANDLING ACTIONS
// ============================================================================

export const storeError = assign({
  error: ({ event }: any): string => {
    if ('error' in event) {
      return event.error?.message || event.error?.toString() || 'Unknown error';
    }
    return 'Unknown error';
  },
});

// ============================================================================
// LOGGING ACTIONS (Side Effects)
// ============================================================================

export const logEntry = ({ context }: { context: AnimalContext }) => {
  console.log('[State Entry]', context.animalLine || '(no line)');
};

export const logExit = () => {
  console.log('[State Exit]');
};

// ============================================================================
// EXPORT ALL ACTIONS AS OBJECT
// ============================================================================

export const actions: Record<string, any> = {
  // Narration
  setWakeLine,
  setAskVibeLine,
  setAuditionIntroLine,
  setUnsureLine,
  setFallbackLine,
  setJammingLine,
  setBargeInLine,
  setSessionEndLine,
  clearAnimalLine,
  setNarrationLine,
  
  // Session
  initSession,
  storeUtterance,
  storeRequestPrompt,
  
  // Candidates/Audition
  storeCandidates,
  initAudition,
  decrementBars,
  nextGroove,
  
  // Selection
  selectGroove,
  incrementUnsure,
  enableFallback,
  
  // Loop
  incrementLoopBars,
  resetLoopBars,
  
  // Playback
  stopPlayback,
  
  // Reset
  resetContext,
  
  // Error
  storeError,
  
  // Logging
  logEntry,
  logExit,
};
