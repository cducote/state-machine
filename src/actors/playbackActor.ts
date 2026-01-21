/**
 * Playback Actor - Timer-based playback simulation
 * 
 * This actor handles:
 * - Bar timing (emits TICK_BAR at regular intervals)
 * - Announce timing (brief pause before audition)
 * 
 * In the future, this could be extended to control real MIDI playback.
 * The actor only sends events - it does not mutate UI directly.
 */

import { fromCallback } from 'xstate';

// ============================================================================
// CONFIGURATION
// ============================================================================

/** Milliseconds per bar (simulated playback speed) */
export const BAR_INTERVAL_MS = 400;

/** Milliseconds for announce pause */
export const ANNOUNCE_DELAY_MS = 800;

// ============================================================================
// BAR TIMER ACTOR
// ============================================================================

/**
 * Bar timer service - emits TICK_BAR events at regular intervals
 * Used for auditioning and jamming states.
 */
export const barTimerActor = fromCallback(({ sendBack }) => {
  console.log('[PlaybackActor] Bar timer started');
  
  const intervalId = setInterval(() => {
    sendBack({ type: 'TICK_BAR' });
  }, BAR_INTERVAL_MS);
  
  // Cleanup function - called when actor is stopped
  return () => {
    console.log('[PlaybackActor] Bar timer stopped');
    clearInterval(intervalId);
  };
});

// ============================================================================
// ANNOUNCE TIMER ACTOR
// ============================================================================

/**
 * Announce timer - brief pause before auditioning starts
 * Gives time for Animal's spoken line to be "heard".
 */
export const announceTimerActor = fromCallback(({ sendBack }) => {
  console.log('[PlaybackActor] Announce timer started');
  
  const timeoutId = setTimeout(() => {
    sendBack({ type: 'ANNOUNCE_DONE' });
  }, ANNOUNCE_DELAY_MS);
  
  // Cleanup function
  return () => {
    console.log('[PlaybackActor] Announce timer stopped');
    clearTimeout(timeoutId);
  };
});

// ============================================================================
// FUTURE: MIDI PLAYBACK ACTOR
// ============================================================================

/**
 * Placeholder for future MIDI playback integration.
 * 
 * interface MidiPlaybackInput {
 *   grooveId: GrooveId;
 *   tempoBpm: number;
 *   loop: boolean;
 * }
 * 
 * export const midiPlaybackActor = fromCallback(({ input, sendBack }) => {
 *   // Initialize MIDI playback
 *   // Send TICK_BAR events in sync with actual playback
 *   // Return cleanup to stop playback
 * });
 */
