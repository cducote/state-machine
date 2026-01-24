/**
 * Logic Pro Actor - XState actors for Logic Pro integration
 *
 * This module provides XState actors that wrap the logicProAdapter
 * for integration with the Animal state machine.
 *
 * Actor Types:
 * - fromPromise: One-shot operations (load grooves, set tempo, connect)
 * - fromCallback: Continuous operations (playback with bar tracking)
 *
 * The actors handle:
 * - Connection verification
 * - Groove loading with tempo sync
 * - Playback control with bar position polling
 * - Error handling and recovery
 */

import { fromCallback, fromPromise } from 'xstate';
import * as logicPro from '../adapters/logicProAdapter';

// ============================================================================
// CONFIGURATION
// ============================================================================

/** Polling interval for bar position during playback (ms) */
const POSITION_POLL_INTERVAL_MS = 200;

/** Default bars per groove during audition */
const DEFAULT_BARS_PER_GROOVE = 8;

// ============================================================================
// TYPES
// ============================================================================

export interface LoadGroovesInput {
  midiPaths: [string, string, string];
  tempo: number;
}

export interface PlaybackInput {
  startBar?: number;
}

export interface AuditionInput {
  barPositions: [number, number, number];
  barsPerGroove: number;
}

export interface JammingInput {
  startBar: number;
  loopLength: number;
}

// ============================================================================
// ONE-SHOT ACTORS (fromPromise)
// ============================================================================

/**
 * Connect to Logic Pro and verify accessibility
 *
 * Use this at startup to verify Logic Pro is running and accessible.
 * Will fail if Logic Pro is not running or is in fullscreen mode.
 */
export const connectToLogicProActor = fromPromise<boolean, void>(async () => {
  console.log('[LogicProActor] Connecting to Logic Pro...');

  // Log environment status on first connection
  logicPro.logEnvironmentStatus();

  const connected = await logicPro.checkConnection();

  if (!connected) {
    throw new Error(
      'Could not connect to Logic Pro. ' +
      'Make sure Logic Pro is running and NOT in fullscreen mode.'
    );
  }

  console.log('[LogicProActor] Connected to Logic Pro');
  return true;
});

/**
 * Load three grooves into Logic Pro at configured bar positions
 *
 * This actor:
 * 1. Sets the tempo
 * 2. Loads MIDI files at bars 1, 9, 17 (configurable)
 */
export const loadGroovesActor = fromPromise<boolean, LoadGroovesInput>(
  async ({ input }) => {
    console.log('[LogicProActor] Loading grooves...', input.midiPaths);

    // Set tempo first
    const tempoSet = await logicPro.setTempo(input.tempo);
    if (!tempoSet) {
      throw new Error(`Failed to set tempo to ${input.tempo} BPM in Logic Pro`);
    }
    console.log(`[LogicProActor] Tempo set to ${input.tempo} BPM`);

    // Load the three grooves
    const loaded = await logicPro.loadGrooves(input.midiPaths);
    if (!loaded) {
      throw new Error('Failed to load grooves into Logic Pro');
    }

    console.log('[LogicProActor] Grooves loaded successfully');
    return true;
  }
);

/**
 * Set tempo in Logic Pro
 */
export const setTempoActor = fromPromise<boolean, { tempo: number }>(
  async ({ input }) => {
    console.log(`[LogicProActor] Setting tempo to ${input.tempo} BPM`);

    const success = await logicPro.setTempo(input.tempo);
    if (!success) {
      throw new Error(`Failed to set tempo to ${input.tempo} BPM`);
    }

    return true;
  }
);

/**
 * Go to specific bar position
 */
export const goToBarActor = fromPromise<boolean, { bar: number }>(
  async ({ input }) => {
    console.log(`[LogicProActor] Going to bar ${input.bar}`);

    const success = await logicPro.goToBar(input.bar);
    if (!success) {
      throw new Error(`Failed to go to bar ${input.bar}`);
    }

    return true;
  }
);

/**
 * Stop Logic Pro playback
 */
export const stopPlaybackActor = fromPromise<boolean, void>(async () => {
  console.log('[LogicProActor] Stopping playback');

  const success = await logicPro.stop();
  if (!success) {
    throw new Error('Failed to stop playback');
  }

  return true;
});

// ============================================================================
// CONTINUOUS ACTORS (fromCallback)
// ============================================================================

/**
 * Simple playback actor - starts playback and polls bar position
 *
 * Emits:
 * - TICK_BAR: When the bar number changes
 * - LOGIC_PRO_ERROR: On errors
 *
 * Cleanup stops playback when the actor is stopped.
 */
export const logicProPlaybackActor = fromCallback<
  { type: 'TICK_BAR' } | { type: 'LOGIC_PRO_ERROR'; error: string },
  PlaybackInput
>(({ sendBack, input }) => {
  console.log('[LogicProActor] Starting playback...');

  let isRunning = true;
  let lastBar = input?.startBar || 1;

  // Async IIFE to handle startup
  (async () => {
    try {
      // Go to start position if specified
      if (input?.startBar) {
        await logicPro.goToBar(input.startBar);
      }

      // Start playing
      const started = await logicPro.play();
      if (!started) {
        sendBack({ type: 'LOGIC_PRO_ERROR', error: 'Failed to start playback' });
        return;
      }

      // Poll position at regular intervals
      const pollInterval = setInterval(async () => {
        if (!isRunning) {
          clearInterval(pollInterval);
          return;
        }

        try {
          const position = await logicPro.getPosition();
          if (position && position.bar !== lastBar) {
            lastBar = position.bar;
            sendBack({ type: 'TICK_BAR' });
          }
        } catch (err) {
          console.error('[LogicProActor] Position poll error:', err);
        }
      }, POSITION_POLL_INTERVAL_MS);
    } catch (err) {
      const error = err instanceof Error ? err.message : 'Unknown error';
      sendBack({ type: 'LOGIC_PRO_ERROR', error });
    }
  })();

  // Cleanup function - stop playback when actor is cancelled
  return () => {
    console.log('[LogicProActor] Stopping playback...');
    isRunning = false;
    logicPro.stop().catch(console.error);
  };
});

/**
 * Audition actor - plays through grooves A, B, C at their bar positions
 *
 * This actor:
 * 1. Starts at groove A's bar position
 * 2. Emits TICK_BAR as bars progress
 * 3. Jumps to groove B after barsPerGroove bars
 * 4. Jumps to groove C after another barsPerGroove bars
 * 5. Emits AUDITION_GROOVE_STARTED when each groove begins
 *
 * Emits:
 * - TICK_BAR: Each bar change
 * - AUDITION_GROOVE_STARTED: When A, B, or C starts playing
 * - LOGIC_PRO_ERROR: On errors
 */
export const auditionActor = fromCallback<
  | { type: 'TICK_BAR' }
  | { type: 'AUDITION_GROOVE_STARTED'; groove: 'A' | 'B' | 'C' }
  | { type: 'LOGIC_PRO_ERROR'; error: string },
  AuditionInput
>(({ sendBack, input }) => {
  console.log('[LogicProActor] Starting audition...');

  const { barPositions, barsPerGroove = DEFAULT_BARS_PER_GROOVE } = input;
  let isRunning = true;
  let currentGrooveIndex = 0;
  let barsInCurrentGroove = 0;
  let lastBar = barPositions[0];

  const grooveLabels: ('A' | 'B' | 'C')[] = ['A', 'B', 'C'];

  (async () => {
    try {
      // Go to first groove position and start playback
      await logicPro.goToBar(barPositions[0]);
      await logicPro.play();

      // Announce groove A started
      sendBack({ type: 'AUDITION_GROOVE_STARTED', groove: 'A' });

      // Poll and track bar changes
      const pollInterval = setInterval(async () => {
        if (!isRunning) {
          clearInterval(pollInterval);
          return;
        }

        try {
          const position = await logicPro.getPosition();
          if (!position) return;

          // Detect bar change
          if (position.bar !== lastBar) {
            lastBar = position.bar;
            barsInCurrentGroove++;

            sendBack({ type: 'TICK_BAR' });

            // Check if we need to move to next groove
            if (barsInCurrentGroove >= barsPerGroove && currentGrooveIndex < 2) {
              currentGrooveIndex++;
              barsInCurrentGroove = 0;

              // Jump to next groove position
              await logicPro.goToBar(barPositions[currentGrooveIndex]);

              sendBack({
                type: 'AUDITION_GROOVE_STARTED',
                groove: grooveLabels[currentGrooveIndex],
              });
            }
          }
        } catch (err) {
          console.error('[LogicProActor] Audition poll error:', err);
        }
      }, POSITION_POLL_INTERVAL_MS);
    } catch (err) {
      const error = err instanceof Error ? err.message : 'Unknown error';
      sendBack({ type: 'LOGIC_PRO_ERROR', error });
    }
  })();

  return () => {
    console.log('[LogicProActor] Stopping audition...');
    isRunning = false;
    logicPro.stop().catch(console.error);
  };
});

/**
 * Jamming actor - loops selected groove indefinitely
 *
 * This actor:
 * 1. Starts playback at the specified bar
 * 2. Loops back to start when reaching the end of the groove
 * 3. Emits TICK_BAR for each bar played
 *
 * Emits:
 * - TICK_BAR: Each bar change
 * - LOGIC_PRO_ERROR: On errors
 */
export const jammingActor = fromCallback<
  { type: 'TICK_BAR' } | { type: 'LOGIC_PRO_ERROR'; error: string },
  JammingInput
>(({ sendBack, input }) => {
  console.log(`[LogicProActor] Starting jam loop from bar ${input.startBar}`);

  let isRunning = true;
  let lastBar = input.startBar;

  (async () => {
    try {
      await logicPro.goToBar(input.startBar);
      await logicPro.play();

      const pollInterval = setInterval(async () => {
        if (!isRunning) {
          clearInterval(pollInterval);
          return;
        }

        try {
          const position = await logicPro.getPosition();
          if (!position) return;

          if (position.bar !== lastBar) {
            lastBar = position.bar;
            sendBack({ type: 'TICK_BAR' });

            // Loop back to start if we've gone past the groove
            if (position.bar >= input.startBar + input.loopLength) {
              await logicPro.goToBar(input.startBar);
              lastBar = input.startBar;
            }
          }
        } catch (err) {
          console.error('[LogicProActor] Jamming poll error:', err);
        }
      }, POSITION_POLL_INTERVAL_MS);
    } catch (err) {
      const error = err instanceof Error ? err.message : 'Unknown error';
      sendBack({ type: 'LOGIC_PRO_ERROR', error });
    }
  })();

  return () => {
    console.log('[LogicProActor] Stopping jam loop...');
    isRunning = false;
    logicPro.stop().catch(console.error);
  };
});

/**
 * Replay single groove actor - plays one groove for a specified number of bars
 *
 * This actor plays a single groove (used for "replay A/B/C" functionality)
 * and emits TICK_BAR events. It does NOT loop - stops after the specified bars.
 */
export const replayGrooveActor = fromCallback<
  { type: 'TICK_BAR' } | { type: 'REPLAY_COMPLETE' } | { type: 'LOGIC_PRO_ERROR'; error: string },
  { startBar: number; totalBars: number }
>(({ sendBack, input }) => {
  console.log(`[LogicProActor] Replaying groove from bar ${input.startBar} for ${input.totalBars} bars`);

  let isRunning = true;
  let barsPlayed = 0;
  let lastBar = input.startBar;

  (async () => {
    try {
      await logicPro.goToBar(input.startBar);
      await logicPro.play();

      const pollInterval = setInterval(async () => {
        if (!isRunning) {
          clearInterval(pollInterval);
          return;
        }

        try {
          const position = await logicPro.getPosition();
          if (!position) return;

          if (position.bar !== lastBar) {
            lastBar = position.bar;
            barsPlayed++;

            sendBack({ type: 'TICK_BAR' });

            // Check if we've played enough bars
            if (barsPlayed >= input.totalBars) {
              clearInterval(pollInterval);
              isRunning = false;
              await logicPro.stop();
              sendBack({ type: 'REPLAY_COMPLETE' });
            }
          }
        } catch (err) {
          console.error('[LogicProActor] Replay poll error:', err);
        }
      }, POSITION_POLL_INTERVAL_MS);
    } catch (err) {
      const error = err instanceof Error ? err.message : 'Unknown error';
      sendBack({ type: 'LOGIC_PRO_ERROR', error });
    }
  })();

  return () => {
    console.log('[LogicProActor] Stopping replay...');
    isRunning = false;
    logicPro.stop().catch(console.error);
  };
});

// ============================================================================
// UTILITY EXPORTS
// ============================================================================

/**
 * Get the bar position for a specific groove slot
 */
export function getGrooveBarPosition(groove: 'A' | 'B' | 'C'): number {
  return logicPro.getBarForGroove(groove);
}

/**
 * Check if Logic Pro adapter is in simulation mode
 */
export function isSimulationMode(): boolean {
  return logicPro.isSimulationMode();
}
