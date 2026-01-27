/**
 * Guard Functions for AnimalAI State Machine
 *
 * Guards are pure functions that return boolean values.
 * They determine whether transitions should be taken.
 *
 * All guards receive { context, event } and return true/false.
 */

import type { AnimalContext, AnimalEvent } from './types';
import { parseVoiceCommand, hasRequiredFields } from '../database/grooveParser';

// ============================================================================
// CANDIDATE GUARDS
// ============================================================================

/**
 * Check if candidates exist and are non-empty
 */
export function hasCandidates({ context }: { context: AnimalContext }): boolean {
  return context.candidates !== null && context.candidates.length > 0;
}

// ============================================================================
// AUDITION GUARDS
// ============================================================================

/**
 * Check if we should move to next groove (barsRemaining === 0 and not at last groove)
 */
export function shouldNextGroove({ context }: { context: AnimalContext }): boolean {
  return context.barsRemaining === 0 && context.auditionIndex < 2;
}

/**
 * Check if audition is complete (all 3 grooves played)
 */
export function auditionComplete({ context }: { context: AnimalContext }): boolean {
  return context.barsRemaining === 0 && context.auditionIndex === 2;
}

// ============================================================================
// FALLBACK GUARDS
// ============================================================================

/**
 * Check if we should enable UI fallback (after 2 failed attempts)
 */
export function shouldEnableFallback({ context }: { context: AnimalContext }): boolean {
  return context.unsureCount >= 2;
}

/**
 * Check if fallback is not yet enabled (for incrementing unsure count)
 */
export function fallbackNotEnabled({ context }: { context: AnimalContext }): boolean {
  return context.unsureCount < 2;
}

// ============================================================================
// LOOP GUARDS
// ============================================================================

/**
 * Check if max loop bars reached (safety limit)
 */
export function maxLoopReached({ context }: { context: AnimalContext }): boolean {
  return context.loopBarsPlayed >= 200;
}

// ============================================================================
// CLARIFICATION GUARDS
// ============================================================================

/**
 * Check if both BPM and powerHand are missing
 */
export function missingBoth({ event }: { event: AnimalEvent }): boolean {
  if (event.type !== 'NEEDS_CLARIFICATION') return false;
  return event.missing.includes('bpm') && event.missing.includes('powerHand');
}

/**
 * Check if only BPM is missing
 */
export function missingBpm({ event }: { event: AnimalEvent }): boolean {
  if (event.type !== 'NEEDS_CLARIFICATION') return false;
  return event.missing.includes('bpm') && !event.missing.includes('powerHand');
}

/**
 * Check if only powerHand is missing
 */
export function missingPowerHand({ event }: { event: AnimalEvent }): boolean {
  if (event.type !== 'NEEDS_CLARIFICATION') return false;
  return !event.missing.includes('bpm') && event.missing.includes('powerHand');
}

/**
 * Check if filter is now complete after clarification
 */
export function filterNowComplete({ context, event }: { context: AnimalContext; event: AnimalEvent }): boolean {
  if (event.type !== 'CLARIFY_ANSWER' || !context.pendingFilter) return false;
  const parsed = parseVoiceCommand(event.text);
  const merged = {
    ...context.pendingFilter,
    ...(parsed.bpm && { bpm: parsed.bpm }),
    ...(parsed.powerHand && { powerHand: parsed.powerHand }),
  };
  return hasRequiredFields(merged);
}

/**
 * Check if still missing BPM after clarification
 */
export function stillMissingBpm({ context, event }: { context: AnimalContext; event: AnimalEvent }): boolean {
  if (event.type !== 'CLARIFY_ANSWER' || !context.pendingFilter) return false;
  const parsed = parseVoiceCommand(event.text);
  const merged = {
    ...context.pendingFilter,
    ...(parsed.bpm && { bpm: parsed.bpm }),
    ...(parsed.powerHand && { powerHand: parsed.powerHand }),
  };
  return !merged.bpm && !!merged.powerHand;
}

/**
 * Check if still missing powerHand after clarification
 */
export function stillMissingPowerHand({ context, event }: { context: AnimalContext; event: AnimalEvent }): boolean {
  if (event.type !== 'CLARIFY_ANSWER' || !context.pendingFilter) return false;
  const parsed = parseVoiceCommand(event.text);
  const merged = {
    ...context.pendingFilter,
    ...(parsed.bpm && { bpm: parsed.bpm }),
    ...(parsed.powerHand && { powerHand: parsed.powerHand }),
  };
  return !!merged.bpm && !merged.powerHand;
}

// ============================================================================
// REPLAY GUARDS
// ============================================================================

/**
 * Check if replay is complete (16 bars played)
 */
export function replayComplete({ context }: { context: AnimalContext }): boolean {
  return context.barsRemaining === 0;
}

// ============================================================================
// PRELOAD GUARDS
// ============================================================================

/**
 * Check if preloaded "more options" results are available
 */
export function hasPreloadedMoreOptions({ context }: { context: AnimalContext }): boolean {
  return !!(context.preloadedSearches?.moreOptions?.candidates?.length);
}

/**
 * Check if preloaded "BPM up" results are available
 */
export function hasPreloadedBpmUp({ context }: { context: AnimalContext }): boolean {
  return !!(context.preloadedSearches?.bpmUp?.candidates?.length);
}

/**
 * Check if preloaded "BPM down" results are available
 */
export function hasPreloadedBpmDown({ context }: { context: AnimalContext }): boolean {
  return !!(context.preloadedSearches?.bpmDown?.candidates?.length);
}

// ============================================================================
// LOGIC PRO GUARDS
// ============================================================================

/**
 * Check if Logic Pro integration is enabled
 */
export function isLogicProEnabled({ context }: { context: AnimalContext }): boolean {
  return context.logicProConfig?.enabled ?? false;
}

/**
 * Check if Logic Pro is connected
 */
export function isLogicProConnected({ context }: { context: AnimalContext }): boolean {
  return context.logicPro?.isConnected ?? false;
}

/**
 * Check if all candidates have local paths for Logic Pro
 */
export function candidatesHaveLocalPaths({ context }: { context: AnimalContext }): boolean {
  if (!context.candidates) return false;
  return context.candidates.every(c => !!c.localPath);
}

// ============================================================================
// VIRTUAL MIDI GUARDS
// ============================================================================

/**
 * Check if Virtual MIDI integration is enabled
 */
export function isVirtualMidiEnabled({ context }: { context: AnimalContext }): boolean {
  return context.virtualMidiConfig?.enabled ?? false;
}

// ============================================================================
// CONFIG VALIDATION GUARDS
// ============================================================================

/**
 * Check if configuration is valid for starting a session
 * Requires: MIDI output port to be set (grooves.json is bundled, always has grooves)
 * Checks both context AND localStorage for the MIDI port (settings persist across sessions)
 */
export function isConfigValid({ context }: { context: AnimalContext }): boolean {
  const hasGrooves = true; // grooves.json is bundled, always has grooves

  // Check context first, then localStorage
  const hasMidiPortInContext = context.virtualMidiConfig?.midiOutputPort !== undefined;
  const hasMidiPortInStorage = (() => {
    try {
      const stored = localStorage.getItem('animal_midi_output_port');
      return stored !== null && stored !== '';
    } catch {
      return false;
    }
  })();

  return hasGrooves && (hasMidiPortInContext || hasMidiPortInStorage);
}

/**
 * Check if Virtual MIDI is connected
 */
export function isVirtualMidiConnected({ context }: { context: AnimalContext }): boolean {
  return context.virtualMidi?.isConnected ?? false;
}

// ============================================================================
// QUERY GUARDS
// ============================================================================

/**
 * Check if there is a current query (filter or request prompt)
 */
export function hasCurrentQuery({ context }: { context: AnimalContext }): boolean {
  return !!(context.searchLog?.filter || context.requestPrompt);
}

// ============================================================================
// INTENT TRACKING GUARDS
// ============================================================================

/**
 * Check if we should offer to restart after too many misunderstood requests
 */
export function shouldOfferRestart({ context }: { context: AnimalContext }): boolean {
  return context.missedIntentCount >= 5;
}

// ============================================================================
// EXPORT ALL GUARDS AS OBJECT
// ============================================================================

export const guards = {
  hasCandidates,
  shouldNextGroove,
  auditionComplete,
  shouldEnableFallback,
  fallbackNotEnabled,
  maxLoopReached,
  // Clarification
  missingBoth,
  missingBpm,
  missingPowerHand,
  filterNowComplete,
  stillMissingBpm,
  stillMissingPowerHand,
  // Replay
  replayComplete,
  // Preload
  hasPreloadedMoreOptions,
  hasPreloadedBpmUp,
  hasPreloadedBpmDown,
  // Logic Pro
  isLogicProEnabled,
  isLogicProConnected,
  candidatesHaveLocalPaths,
  // Virtual MIDI
  isVirtualMidiEnabled,
  isVirtualMidiConnected,
  // Query
  hasCurrentQuery,
  // Intent tracking
  shouldOfferRestart,
  // Config validation
  isConfigValid,
};
