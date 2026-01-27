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
  auditionCompleteLines,
  feedbackLines,
  clarifyBpmLines,
  clarifyPowerHandLines,
  clarifyBothLines,
  replayAllLines,
  tempoUpLines,
  tempoDownLines,
  moreOptionsLines,
  moreOptionsIntroLines,
  getWhereAreWeResponse,
} from '../voice/responseBank';
import { parseVoiceCommand, applyDefaults } from '../database/grooveParser';
import type { GrooveFilter } from '../database/types';
import { preloadSearchResults } from '../database/preloadSearches';
import type { PreloadedSearches } from './types';

// ============================================================================
// CONTEXT UPDATE HELPERS (Pure)
// ============================================================================

export function generateSessionId(): string {
  return `session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

// Keep only last 50 messages to prevent memory bloat
const MAX_CHAT_HISTORY = 50;

function addToChatHistory<T extends { text: string; timestamp: number }>(
  history: T[],
  newMessage: T
): T[] {
  const updated = [...history, newMessage];
  return updated.length > MAX_CHAT_HISTORY
    ? updated.slice(updated.length - MAX_CHAT_HISTORY)
    : updated;
}

// ============================================================================
// NARRATION LINE ACTIONS
// ============================================================================

// Helper to create line-setting actions that also track animal chat history
function createLineAction(lineGetter: (context: AnimalContext) => string) {
  return assign({
    animalLine: ({ context }: { context: AnimalContext }) => lineGetter(context),
    animalChatHistory: ({ context }: { context: AnimalContext }) => {
      const line = lineGetter(context);
      if (line) {
        return addToChatHistory(context.animalChatHistory, {
          text: line,
          timestamp: Date.now(),
        });
      }
      return context.animalChatHistory;
    },
  });
}

export const setWakeLine = createLineAction(() => pickRandom(wakeLines));

export const setAskVibeLine = createLineAction(() => pickRandom(askVibeLines));

export const setAuditionIntroLine = createLineAction(() => pickRandom(auditionIntroLines));

export const setUnsureLine = createLineAction(() => pickRandom(unsureLines));

export const setFallbackLine = assign({
  animalLine: () => pickRandom(fallbackEnabledLines),
  uiFallbackEnabled: true,
  animalChatHistory: ({ context }: { context: AnimalContext }) => {
    const line = pickRandom(fallbackEnabledLines);
    return addToChatHistory(context.animalChatHistory, {
      text: line,
      timestamp: Date.now(),
    });
  },
});

export const setJammingLine = createLineAction(() => pickRandom(jammingLines));

export const setBargeInLine = createLineAction(() => pickRandom(bargeInLines));

export const setSessionEndLine = createLineAction(() => pickRandom(sessionEndLines));

export const setAuditionCompleteLine = createLineAction(() => pickRandom(auditionCompleteLines));

export const setFeedbackLine = createLineAction(() => pickRandom(feedbackLines));

export const setClarifyBpmLine = assign({
  animalLine: () => pickRandom(clarifyBpmLines),
  clarifyingField: 'bpm' as const,
  animalChatHistory: ({ context }: { context: AnimalContext }) => {
    const line = pickRandom(clarifyBpmLines);
    return addToChatHistory(context.animalChatHistory, {
      text: line,
      timestamp: Date.now(),
    });
  },
});

export const setClarifyPowerHandLine = assign({
  animalLine: () => pickRandom(clarifyPowerHandLines),
  clarifyingField: 'powerHand' as const,
  animalChatHistory: ({ context }: { context: AnimalContext }) => {
    const line = pickRandom(clarifyPowerHandLines);
    return addToChatHistory(context.animalChatHistory, {
      text: line,
      timestamp: Date.now(),
    });
  },
});

export const setClarifyBothLine = assign({
  animalLine: () => pickRandom(clarifyBothLines),
  clarifyingField: 'bpm' as const, // Start with BPM
  animalChatHistory: ({ context }: { context: AnimalContext }) => {
    const line = pickRandom(clarifyBothLines);
    return addToChatHistory(context.animalChatHistory, {
      text: line,
      timestamp: Date.now(),
    });
  },
});

export const setReplayAllLine = createLineAction(() => pickRandom(replayAllLines));

export const setTempoUpLine = createLineAction(() => pickRandom(tempoUpLines));

export const setTempoDownLine = createLineAction(() => pickRandom(tempoDownLines));

export const setMoreOptionsLine = createLineAction(() => pickRandom(moreOptionsLines));

export const setMoreOptionsIntroLine = createLineAction(() => pickRandom(moreOptionsIntroLines));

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
  animalChatHistory: ({ context, event }: { context: AnimalContext; event: any }) => {
    let line = '';
    if (event.output && event.output.line) {
      line = event.output.line;
    } else if (event.type === 'NARRATION_READY' && event.line) {
      line = event.line;
    }
    if (line) {
      return addToChatHistory(context.animalChatHistory, {
        text: line,
        timestamp: Date.now(),
      });
    }
    return context.animalChatHistory;
  },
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
  pendingFilter: null,
  clarifyingField: null,
  excludedGrooveIds: [],
  searchLog: null,
  preloadedSearches: null,
});

export const storeUtterance = assign({
  lastUtterance: ({ event }: { event: AnimalEvent }) => {
    if (event.type === 'VOICE_UTTERANCE') return event.text;
    return '';
  },
  userChatHistory: ({ context, event }: { context: AnimalContext; event: AnimalEvent }) => {
    if (event.type === 'VOICE_UTTERANCE') {
      return addToChatHistory(context.userChatHistory, {
        text: event.text,
        timestamp: Date.now(),
      });
    }
    return context.userChatHistory;
  },
});

export const storeRequestPrompt = assign({
  requestPrompt: ({ event }: { event: AnimalEvent }) => {
    if (event.type === 'SUBMIT_REQUEST') return event.prompt;
    return null;
  },
  userChatHistory: ({ context, event }: { context: AnimalContext; event: AnimalEvent }) => {
    if (event.type === 'SUBMIT_REQUEST') {
      return addToChatHistory(context.userChatHistory, {
        text: event.prompt,
        timestamp: Date.now(),
      });
    }
    return context.userChatHistory;
  },
});

// ============================================================================
// CANDIDATE/AUDITION ACTIONS
// ============================================================================

export const storeCandidates = assign({
  candidates: ({ event }: any) => {
    // Handle new format: { candidates, searchLog }
    if ('output' in event && event.output?.candidates) return event.output.candidates;
    // Handle legacy format
    if ('output' in event && event.output) return event.output;
    if ('candidates' in event) return event.candidates;
    return null;
  },
  searchLog: ({ event }: any) => {
    // Extract searchLog from actor output
    if ('output' in event && event.output?.searchLog) return event.output.searchLog;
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
  // Preload search results when moving to groove B (index 0 → 1)
  preloadedSearches: ({ context }: { context: AnimalContext }): PreloadedSearches | null => {
    // Only preload when transitioning to groove B (auditionIndex will become 1)
    if (context.auditionIndex === 0 && !context.preloadedSearches) {
      console.log('[Action] nextGroove: Starting preload during groove B');
      return preloadSearchResults(context.searchLog?.filter, context.requestPrompt);
    }
    return context.preloadedSearches;
  },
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
// CLARIFICATION ACTIONS
// ============================================================================

export const storePendingFilter = assign({
  pendingFilter: ({ event }: any): GrooveFilter | null => {
    if (event.type === 'NEEDS_CLARIFICATION' && event.filter) {
      return event.filter;
    }
    return null;
  },
  clarifyingField: ({ event }: any): 'bpm' | 'powerHand' | null => {
    if (event.type === 'NEEDS_CLARIFICATION' && event.missing) {
      // Return the first missing field
      return event.missing[0] || null;
    }
    return null;
  },
});

export const mergeClarifyAnswer = assign({
  pendingFilter: ({ context, event }: { context: AnimalContext; event: AnimalEvent }): GrooveFilter | null => {
    if (event.type !== 'CLARIFY_ANSWER' || !context.pendingFilter) {
      return context.pendingFilter;
    }
    // Parse the answer to extract BPM or power hand
    const parsed = parseVoiceCommand(event.text);
    return {
      ...context.pendingFilter,
      ...(parsed.bpm && { bpm: parsed.bpm }),
      ...(parsed.powerHand && { powerHand: parsed.powerHand }),
    };
  },
  requestPrompt: ({ context, event }: { context: AnimalContext; event: AnimalEvent }): string | null => {
    if (event.type !== 'CLARIFY_ANSWER') return context.requestPrompt;
    // Combine original prompt with clarification
    return `${context.requestPrompt || ''} ${event.text}`.trim();
  },
});

export const applyFilterDefaults = assign({
  pendingFilter: ({ context }: { context: AnimalContext }): GrooveFilter | null => {
    if (!context.pendingFilter) return null;
    return applyDefaults(context.pendingFilter);
  },
});

// ============================================================================
// TEMPO ACTIONS
// ============================================================================

export const setSessionTempoFromGroove = assign({
  sessionTempo: ({ context }: { context: AnimalContext }): number => {
    // Get BPM from selected groove's searchLog
    if (context.searchLog && context.selectedGroove) {
      const candidate = context.searchLog.candidates.find(c => c.id === context.selectedGroove);
      if (candidate) {
        return candidate.bpm;
      }
    }
    return context.sessionTempo;
  },
});

export const increaseSessionTempo = assign({
  sessionTempo: ({ context }: { context: AnimalContext }): number => {
    return Math.min(300, context.sessionTempo + 10);
  },
});

export const decreaseSessionTempo = assign({
  sessionTempo: ({ context }: { context: AnimalContext }): number => {
    return Math.max(40, context.sessionTempo - 10);
  },
});

// Respond with current tempo - sets Animal's line
export const respondWithCurrentTempo = assign({
  animalLine: ({ context }: { context: AnimalContext }): string => {
    // If no groove request has been made yet, tempo isn't really "set"
    if (!context.requestPrompt && !context.candidates) {
      console.log('[Action] respondWithCurrentTempo: no tempo set yet');
      return "We haven't set one yet dude, let's pull some grooves first";
    }
    const tempo = context.sessionTempo || context.tempoBpm || 120;
    console.log(`[Action] respondWithCurrentTempo: ${tempo}`);
    return `${tempo}, dude`;
  },
});

// Set specific tempo from SET_TEMPO event
export const setSpecificTempo = assign({
  sessionTempo: ({ event }: any): number => {
    if ('bpm' in event && typeof event.bpm === 'number') {
      const bpm = Math.max(40, Math.min(300, event.bpm));
      console.log(`[Action] setSpecificTempo: ${bpm}`);
      return bpm;
    }
    return 120;
  },
  animalLine: ({ event }: any): string => {
    if ('bpm' in event && typeof event.bpm === 'number') {
      return `${event.bpm}, got it`;
    }
    return '';
  },
});

// ============================================================================
// REPLAY ACTIONS
// ============================================================================

export const setReplayGroove = assign({
  selectedGroove: ({ event }: { event: AnimalEvent }): GrooveId | null => {
    if (event.type === 'REPLAY_ONE') return event.groove;
    return null;
  },
});

export const initReplayBars = assign({
  barsRemaining: 16, // 4 bars * 4 times = 16 bars for replay
});

// ============================================================================
// EXCLUSION ACTIONS (for "more options")
// ============================================================================

export const excludeCurrentCandidates = assign({
  excludedGrooveIds: ({ context }: { context: AnimalContext }): number[] => {
    // Get recordIds from current candidates to exclude them from future searches
    if (context.candidates) {
      const newIds = context.candidates
        .map(c => c.recordId)
        .filter((id): id is number => id !== undefined);
      return [...context.excludedGrooveIds, ...newIds];
    }
    return context.excludedGrooveIds;
  },
});

export const clearExcludedGrooves = assign({
  excludedGrooveIds: [] as number[],
});

// Set base groove for "more like" search - uses the selected groove's characteristics
export const setMoreLikeGroove = assign({
  selectedGroove: ({ event }: { event: AnimalEvent }): GrooveId | null => {
    if (event.type === 'MORE_LIKE_GROOVE') return event.groove;
    return null;
  },
  // Update requestPrompt to search for grooves similar to the selected one
  requestPrompt: ({ context, event }: { context: AnimalContext; event: AnimalEvent }): string => {
    if (event.type !== 'MORE_LIKE_GROOVE') return context.requestPrompt || '';

    // Get the candidate info from searchLog
    if (context.searchLog && context.searchLog.candidates) {
      const candidate = context.searchLog.candidates.find(c => c.id === event.groove);
      if (candidate) {
        // Build a new request prompt based on the selected groove's characteristics
        // Keep the same BPM, power hand, and style from the original search
        const filter = context.searchLog.filter;
        const parts: string[] = [];
        if (filter?.bpm) parts.push(`${filter.bpm} BPM`);
        if (filter?.powerHand) parts.push(filter.powerHand);
        if (filter?.genre) parts.push(filter.genre);
        if (filter?.playStyle) parts.push(filter.playStyle);
        if (filter?.partType) parts.push(filter.partType);
        return parts.join(' ') || context.requestPrompt || '';
      }
    }
    return context.requestPrompt || '';
  },
});

// ============================================================================
// BPM SEARCH ADJUSTMENT ACTIONS
// ============================================================================

export const increaseSearchBpm = assign({
  requestPrompt: ({ context }: { context: AnimalContext }): string => {
    // Get current BPM from searchLog and increase by 10
    const currentBpm = context.searchLog?.filter?.bpm || context.sessionTempo || 120;
    const newBpm = Math.min(220, currentBpm + 10);
    // Rebuild the request with new BPM
    const basePrompt = context.requestPrompt || '';
    // Remove old BPM references and add new one
    const withoutBpm = basePrompt.replace(/\d{2,3}\s*bpm|\bat\s*\d{2,3}\b|\baround\s*\d{2,3}\b/gi, '').trim();
    return `${withoutBpm} ${newBpm} BPM`.trim();
  },
});

export const decreaseSearchBpm = assign({
  requestPrompt: ({ context }: { context: AnimalContext }): string => {
    // Get current BPM from searchLog and decrease by 10
    const currentBpm = context.searchLog?.filter?.bpm || context.sessionTempo || 120;
    const newBpm = Math.max(60, currentBpm - 10);
    // Rebuild the request with new BPM
    const basePrompt = context.requestPrompt || '';
    // Remove old BPM references and add new one
    const withoutBpm = basePrompt.replace(/\d{2,3}\s*bpm|\bat\s*\d{2,3}\b|\baround\s*\d{2,3}\b/gi, '').trim();
    return `${withoutBpm} ${newBpm} BPM`.trim();
  },
});

// ============================================================================
// PRELOAD USAGE ACTIONS
// ============================================================================

export const usePreloadedMoreOptions = assign({
  candidates: ({ context }: { context: AnimalContext }) => {
    console.log('[Action] usePreloadedMoreOptions: Using preloaded results');
    return context.preloadedSearches?.moreOptions?.candidates || null;
  },
  searchLog: ({ context }: { context: AnimalContext }) => {
    return context.preloadedSearches?.moreOptions?.searchLog || null;
  },
  preloadedSearches: null as PreloadedSearches | null, // Clear after use
});

export const usePreloadedBpmUp = assign({
  candidates: ({ context }: { context: AnimalContext }) => {
    console.log('[Action] usePreloadedBpmUp: Using preloaded results');
    return context.preloadedSearches?.bpmUp?.candidates || null;
  },
  searchLog: ({ context }: { context: AnimalContext }) => {
    return context.preloadedSearches?.bpmUp?.searchLog || null;
  },
  requestPrompt: ({ context }: { context: AnimalContext }): string => {
    // Update the request prompt to reflect the new BPM
    const newBpm = context.preloadedSearches?.bpmUp?.searchLog?.filter?.bpm;
    if (newBpm) {
      const basePrompt = context.requestPrompt || '';
      const withoutBpm = basePrompt.replace(/\d{2,3}\s*bpm|\bat\s*\d{2,3}\b|\baround\s*\d{2,3}\b/gi, '').trim();
      return `${withoutBpm} ${newBpm} BPM`.trim();
    }
    return context.requestPrompt || '';
  },
  preloadedSearches: null as PreloadedSearches | null, // Clear after use
});

export const usePreloadedBpmDown = assign({
  candidates: ({ context }: { context: AnimalContext }) => {
    console.log('[Action] usePreloadedBpmDown: Using preloaded results');
    return context.preloadedSearches?.bpmDown?.candidates || null;
  },
  searchLog: ({ context }: { context: AnimalContext }) => {
    return context.preloadedSearches?.bpmDown?.searchLog || null;
  },
  requestPrompt: ({ context }: { context: AnimalContext }): string => {
    // Update the request prompt to reflect the new BPM
    const newBpm = context.preloadedSearches?.bpmDown?.searchLog?.filter?.bpm;
    if (newBpm) {
      const basePrompt = context.requestPrompt || '';
      const withoutBpm = basePrompt.replace(/\d{2,3}\s*bpm|\bat\s*\d{2,3}\b|\baround\s*\d{2,3}\b/gi, '').trim();
      return `${withoutBpm} ${newBpm} BPM`.trim();
    }
    return context.requestPrompt || '';
  },
  preloadedSearches: null as PreloadedSearches | null, // Clear after use
});

export const clearPreloadedSearches = assign({
  preloadedSearches: null as PreloadedSearches | null,
});

// ============================================================================
// LOGIC PRO ACTIONS
// ============================================================================

export const setLoadingLogicProLine = createLineAction(() =>
  'Loading grooves into Logic Pro...'
);

export const setLogicProGroovesLoaded = assign({
  logicPro: ({ context }: { context: AnimalContext }) => ({
    ...(context.logicPro || {
      isConnected: true,
      isPlaying: false,
      currentBar: 1,
      currentBeat: 1,
      tempo: context.tempoBpm,
      loadedGrooves: { A: null, B: null, C: null },
    }),
    isConnected: true,
    loadedGrooves: {
      A: context.candidates?.[0]?.localPath || null,
      B: context.candidates?.[1]?.localPath || null,
      C: context.candidates?.[2]?.localPath || null,
    },
  }),
  logicProError: null,
});

export const storeLogicProError = assign({
  logicProError: ({ event }: any): string => {
    if ('error' in event) {
      return event.error?.message || event.error?.toString() || 'Logic Pro error';
    }
    return 'Unknown Logic Pro error';
  },
});

export const clearLogicProError = assign({
  logicProError: null,
});

export const setLogicProConnected = assign({
  logicPro: ({ context }: { context: AnimalContext }) => ({
    ...(context.logicPro || {
      isPlaying: false,
      currentBar: 1,
      currentBeat: 1,
      tempo: context.tempoBpm,
      loadedGrooves: { A: null, B: null, C: null },
    }),
    isConnected: true,
  }),
  logicProError: null,
});

export const setLogicProDisconnected = assign({
  logicPro: ({ context }: { context: AnimalContext }) => ({
    ...(context.logicPro || {
      isPlaying: false,
      currentBar: 1,
      currentBeat: 1,
      tempo: context.tempoBpm,
      loadedGrooves: { A: null, B: null, C: null },
    }),
    isConnected: false,
  }),
});

// ============================================================================
// VIRTUAL MIDI ACTIONS
// ============================================================================

// Silent action - no TTS, just log
export const setLoadingVirtualMidiLine = assign({
  // Don't set animalLine - we don't want TTS for this
});

export const setVirtualMidiConnected = assign({
  virtualMidi: ({ context }: { context: AnimalContext }) => ({
    ...context.virtualMidi,
    isConnected: true,
    error: null,
  }),
});

export const setVirtualMidiLoaded = assign({
  virtualMidi: ({ context }: { context: AnimalContext }) => ({
    ...context.virtualMidi,
    isConnected: true,
    loadedGrooves: {
      A: context.candidates?.[0]?.localPath || null,
      B: context.candidates?.[1]?.localPath || null,
      C: context.candidates?.[2]?.localPath || null,
    },
    error: null,
  }),
});

export const storeVirtualMidiError = assign({
  virtualMidi: ({ context, event }: { context: AnimalContext; event: any }) => ({
    ...context.virtualMidi,
    error: event.error?.message || event.error?.toString() || 'Virtual MIDI error',
  }),
});

export const clearVirtualMidiError = assign({
  virtualMidi: ({ context }: { context: AnimalContext }) => ({
    ...context.virtualMidi,
    error: null,
  }),
});

export const updateVirtualMidiBpm = assign({
  virtualMidi: ({ context, event }: { context: AnimalContext; event: any }) => ({
    ...context.virtualMidi,
    bpm: event.bpm || context.sessionTempo,
  }),
});

export const setVirtualMidiPlaying = assign({
  virtualMidi: ({ context }: { context: AnimalContext }) => ({
    ...context.virtualMidi,
    isPlaying: true,
  }),
});

export const setVirtualMidiStopped = assign({
  virtualMidi: ({ context }: { context: AnimalContext }) => ({
    ...context.virtualMidi,
    isPlaying: false,
    currentBar: 0,
    currentBeat: 0,
  }),
});

// ============================================================================
// BPM QUERY ADJUSTMENT ACTIONS
// ============================================================================

// Adjust query BPM by a delta amount
export const adjustQueryBpm = assign({
  requestPrompt: ({ context, event }: { context: AnimalContext; event: any }): string => {
    if (event.type !== 'ADJUST_QUERY_BPM') return context.requestPrompt || '';
    const currentBpm = context.searchLog?.filter?.bpm || context.sessionTempo || 120;
    const newBpm = Math.max(60, Math.min(220, currentBpm + event.delta));
    const basePrompt = context.requestPrompt || '';
    // Remove existing BPM references
    const withoutBpm = basePrompt.replace(/\d{2,3}\s*bpm|\bat\s*\d{2,3}\b|\baround\s*\d{2,3}\b/gi, '').trim();
    return `${withoutBpm} ${newBpm} BPM`.trim();
  },
});

// Set query BPM to an absolute value
export const setQueryBpm = assign({
  requestPrompt: ({ context, event }: { context: AnimalContext; event: any }): string => {
    if (event.type !== 'SET_QUERY_BPM') return context.requestPrompt || '';
    const basePrompt = context.requestPrompt || '';
    // Remove existing BPM references
    const withoutBpm = basePrompt.replace(/\d{2,3}\s*bpm|\bat\s*\d{2,3}\b|\baround\s*\d{2,3}\b/gi, '').trim();
    return `${withoutBpm} ${event.bpm} BPM`.trim();
  },
});

// ============================================================================
// MODE SELECTION ACTIONS
// ============================================================================

// Set mode to jam
export const setModeJam = assign({
  mode: (): 'jam' => 'jam',
});

// Set mode to write
export const setModeWrite = assign({
  mode: (): 'write' => 'write',
});

// Set the "ask mode" line for Animal
export const setAskModeLine = assign({
  animalLine: (): string => {
    const lines = [
      "Sup dude, what do you wanna do today?",
      "Hey bro, are we jamming or working on something?",
      "What's the plan, dude? Jam session or writing mode?",
    ];
    return lines[Math.floor(Math.random() * lines.length)];
  },
});

// ============================================================================
// INTENT TRACKING ACTIONS
// ============================================================================

// Increment missed intent counter
export const incrementMissedIntent = assign({
  missedIntentCount: ({ context }: { context: AnimalContext }): number =>
    context.missedIntentCount + 1,
});

// Reset missed intent counter (called on successful intent)
export const resetMissedIntent = assign({
  missedIntentCount: (): number => 0,
});

// Set suggestion line when intent is unclear
export const setSuggestionLine = assign({
  animalLine: ({ event }: { event: any }): string => {
    const intros = [
      "Not sure what you meant, dude.",
      "Didn't catch that, bro.",
      "Hmm, try something like:",
    ];
    const intro = intros[Math.floor(Math.random() * intros.length)];
    const suggestions = event.suggestions || [];
    if (suggestions.length > 0) {
      return `${intro} ${suggestions.slice(0, 2).join(' or ')}`;
    }
    return intro;
  },
});

// Set offer restart line after too many misses
export const setOfferRestartLine = assign({
  animalLine: (): string => {
    const lines = [
      "Seems like we're having trouble communicating, dude. Say 'new session' to start fresh.",
      "Let's try again from scratch, bro. Say 'new session' when you're ready.",
    ];
    return lines[Math.floor(Math.random() * lines.length)];
  },
});

// Set line when no query exists for BPM adjustment
export const setNoQueryLine = assign({
  animalLine: (): string => {
    const lines = [
      "We haven't searched for anything yet, dude. Give me a groove first!",
      "No groove request yet, bro. Tell me what style you want first.",
      "Give me a groove request first, then we can tweak the BPM.",
    ];
    return lines[Math.floor(Math.random() * lines.length)];
  },
});

// Set line prompting user to wake Animal first
export const setWakePromptLine = assign({
  animalLine: (): string => {
    const lines = [
      "Say 'Animal' to wake me up, dude!",
      "I'm here, bro! Just say 'Animal' to get started.",
      "Wake me up first, dude. Just say 'Animal'!",
    ];
    return lines[Math.floor(Math.random() * lines.length)];
  },
});

// Set line when config needs setup (e.g., MIDI port not selected)
export const setNeedsSetupLine = assign({
  animalLine: (): string => {
    const lines = [
      "Hey dude, we need to configure some things first. Check the Settings tab.",
      "Hold up bro, gotta set up the MIDI port first. Head to Settings.",
      "Before we jam, dude, pick a MIDI output in Settings.",
    ];
    return lines[Math.floor(Math.random() * lines.length)];
  },
});

// ============================================================================
// WHERE ARE WE ACTIONS (state-specific location responses)
// ============================================================================

// These are state-specific actions that will be called from individual states
// They use the getWhereAreWeResponse helper with state-specific keys

export const setWhereAreWeIdleArmedLine = assign({
  animalLine: (): string => getWhereAreWeResponse('idleArmed'),
});

export const setWhereAreWeIdleListeningLine = assign({
  animalLine: (): string => getWhereAreWeResponse('idleListening'),
});

export const setWhereAreWeWaitingForModeLine = assign({
  animalLine: (): string => getWhereAreWeResponse('waitingForMode'),
});

export const setWhereAreWeWaitingForRequestLine = assign({
  animalLine: (): string => getWhereAreWeResponse('waitingForRequest'),
});

export const setWhereAreWeClarifyingLine = assign({
  animalLine: (): string => getWhereAreWeResponse('clarifying'),
});

export const setWhereAreWeLookingUpLine = assign({
  animalLine: (): string => getWhereAreWeResponse('lookingUpGrooves'),
});

export const setWhereAreWeAuditioningLine = assign({
  animalLine: (): string => getWhereAreWeResponse('auditioning'),
});

export const setWhereAreWeUnsureSelectionLine = assign({
  animalLine: (): string => getWhereAreWeResponse('unsureSelection'),
});

export const setWhereAreWeJammingLine = assign({
  animalLine: (): string => getWhereAreWeResponse('jamming'),
});

export const setWhereAreWeFeedbackLine = assign({
  animalLine: (): string => getWhereAreWeResponse('feedback'),
});

export const setWhereAreWeReplayingLine = assign({
  animalLine: (): string => getWhereAreWeResponse('replayingOne'),
});

export const setWhereAreWeProjectLine = assign({
  animalLine: (): string => getWhereAreWeResponse('projectActive'),
});

export const setWhereAreWeGenericLine = assign({
  animalLine: (): string => "I'm here and ready, dude!",
});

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
  setAuditionCompleteLine,
  setFeedbackLine,
  setClarifyBpmLine,
  setClarifyPowerHandLine,
  setClarifyBothLine,
  setReplayAllLine,
  setTempoUpLine,
  setTempoDownLine,
  setMoreOptionsLine,
  setMoreOptionsIntroLine,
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

  // Clarification
  storePendingFilter,
  mergeClarifyAnswer,
  applyFilterDefaults,

  // Tempo
  setSessionTempoFromGroove,
  increaseSessionTempo,
  decreaseSessionTempo,
  respondWithCurrentTempo,
  setSpecificTempo,

  // Replay
  setReplayGroove,
  initReplayBars,

  // Exclusion
  excludeCurrentCandidates,
  clearExcludedGrooves,

  // More Like
  setMoreLikeGroove,

  // BPM Search Adjustment
  increaseSearchBpm,
  decreaseSearchBpm,

  // BPM Query Adjustment
  adjustQueryBpm,
  setQueryBpm,

  // Mode Selection
  setModeJam,
  setModeWrite,
  setAskModeLine,

  // Intent Tracking
  incrementMissedIntent,
  resetMissedIntent,
  setSuggestionLine,
  setOfferRestartLine,
  setNoQueryLine,
  setWakePromptLine,
  setNeedsSetupLine,

  // Where Are We (state-specific location responses)
  setWhereAreWeIdleArmedLine,
  setWhereAreWeIdleListeningLine,
  setWhereAreWeWaitingForModeLine,
  setWhereAreWeWaitingForRequestLine,
  setWhereAreWeClarifyingLine,
  setWhereAreWeLookingUpLine,
  setWhereAreWeAuditioningLine,
  setWhereAreWeUnsureSelectionLine,
  setWhereAreWeJammingLine,
  setWhereAreWeFeedbackLine,
  setWhereAreWeReplayingLine,
  setWhereAreWeProjectLine,
  setWhereAreWeGenericLine,

  // Preload Usage
  usePreloadedMoreOptions,
  usePreloadedBpmUp,
  usePreloadedBpmDown,
  clearPreloadedSearches,

  // Loop
  incrementLoopBars,
  resetLoopBars,

  // Playback
  stopPlayback,

  // Reset
  resetContext,

  // Error
  storeError,

  // Logic Pro
  setLoadingLogicProLine,
  setLogicProGroovesLoaded,
  storeLogicProError,
  clearLogicProError,
  setLogicProConnected,
  setLogicProDisconnected,

  // Virtual MIDI
  setLoadingVirtualMidiLine,
  setVirtualMidiConnected,
  setVirtualMidiLoaded,
  storeVirtualMidiError,
  clearVirtualMidiError,
  updateVirtualMidiBpm,
  setVirtualMidiPlaying,
  setVirtualMidiStopped,

  // Logging
  logEntry,
  logExit,
};
