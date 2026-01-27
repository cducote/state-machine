/**
 * Virtual MIDI Actor - XState actors for Virtual MIDI Controller integration
 *
 * This module provides XState actors that wrap the virtualMidiAdapter
 * for integration with the Animal state machine.
 *
 * Actor Types:
 * - fromPromise: One-shot operations (connect, load grooves)
 * - fromCallback: Continuous operations (audition, jamming with bar tracking)
 *
 * The actors handle:
 * - Connection to the Virtual MIDI controller
 * - Loading grooves into the 24-bar chain
 * - Audition playback (A→B→C) with bar tracking
 * - Jamming playback (loop selected groove)
 * - BPM changes during playback
 */

import { fromCallback, fromPromise } from 'xstate';
import * as virtualMidi from '../adapters/virtualMidiAdapter';

// ============================================================================
// TYPES
// ============================================================================

export interface LoadMidiInput {
  midiPaths: [string, string, string];
  bpm: number;
  packId?: string;   // Pack ID for note remapping
  packName?: string; // Pack name for note remapping
}

export interface AuditionInput {
  bpm: number;
  barsPerGroove: number;
}

export interface JamInput {
  bpm: number;
  groove: 'A' | 'B' | 'C';
}

export interface ReplayInput {
  bpm: number;
  groove: 'A' | 'B' | 'C';
  totalBars: number;
}

// ============================================================================
// CONFIGURATION
// ============================================================================

/** Default bars per groove during audition */
const DEFAULT_BARS_PER_GROOVE = 8;

// ============================================================================
// ONE-SHOT ACTORS (fromPromise)
// ============================================================================

/**
 * Connect to the Virtual MIDI controller
 *
 * Use this at startup to verify the controller is available.
 */
export const virtualMidiConnectActor = fromPromise<boolean, void>(async () => {
  console.log('[VirtualMidiActor] Connecting to Virtual MIDI...');

  // Log environment status on first connection
  virtualMidi.logEnvironmentStatus();

  const connected = await virtualMidi.connect();

  if (!connected) {
    throw new Error(
      'Could not connect to Virtual MIDI controller. ' +
      'Check that Python and mido are installed.'
    );
  }

  console.log('[VirtualMidiActor] Connected to Virtual MIDI');
  return true;
});

/**
 * Load three grooves into the Virtual MIDI controller
 *
 * This actor:
 * 1. Connects if not already connected
 * 2. Loads the three MIDI files
 * 3. Sets the BPM
 */
export const virtualMidiLoadActor = fromPromise<boolean, LoadMidiInput>(
  async ({ input }) => {
    console.log('[VirtualMidiActor] Loading grooves...', input.midiPaths);

    // Set note remapping based on pack if provided
    if (input.packId && input.packName) {
      console.log(`[VirtualMidiActor] Setting remap for pack: ${input.packName}`);
      virtualMidi.setRemapForPack(input.packId, input.packName);
    }

    // Ensure we're connected
    const state = virtualMidi.getState();
    if (!state.isConnected) {
      const connected = await virtualMidi.connect();
      if (!connected) {
        throw new Error('Failed to connect to Virtual MIDI controller');
      }
    }

    // Load the three grooves
    const loaded = await virtualMidi.loadThreeGrooves(
      input.midiPaths[0],
      input.midiPaths[1],
      input.midiPaths[2]
    );

    if (!loaded) {
      throw new Error('Failed to load grooves into Virtual MIDI controller');
    }

    console.log(`[VirtualMidiActor] Grooves loaded, BPM: ${input.bpm}`);
    return true;
  }
);

/**
 * Set BPM in the Virtual MIDI controller
 */
export const virtualMidiSetBpmActor = fromPromise<boolean, { bpm: number }>(
  async ({ input }) => {
    console.log(`[VirtualMidiActor] Setting BPM to ${input.bpm}`);

    const success = await virtualMidi.setBpm(input.bpm);
    if (!success) {
      throw new Error(`Failed to set BPM to ${input.bpm}`);
    }

    return true;
  }
);

/**
 * Stop Virtual MIDI playback
 */
export const virtualMidiStopActor = fromPromise<boolean, void>(async () => {
  console.log('[VirtualMidiActor] Stopping playback');

  const success = await virtualMidi.stop();
  if (!success) {
    throw new Error('Failed to stop Virtual MIDI playback');
  }

  return true;
});

// ============================================================================
// CONTINUOUS ACTORS (fromCallback)
// ============================================================================

/**
 * Audition actor - plays through grooves A, B, C (8 bars each = 24 bars total)
 *
 * This actor:
 * 1. Starts playback from bar 1
 * 2. Emits TICK_BAR as bars progress
 * 3. Emits AUDITION_GROOVE_STARTED when A, B, or C begins
 * 4. Completes after 24 bars (does not loop)
 *
 * Emits:
 * - TICK_BAR: Each bar change
 * - AUDITION_GROOVE_STARTED: When groove A, B, or C starts playing
 * - MIDI_ERROR: On errors
 */
export const virtualMidiAuditionActor = fromCallback<
  | { type: 'TICK_BAR' }
  | { type: 'AUDITION_GROOVE_STARTED'; groove: 'A' | 'B' | 'C' }
  | { type: 'AUDITION_COMPLETE' }
  | { type: 'MIDI_ERROR'; error: string },
  AuditionInput
>(({ sendBack, input }) => {
  console.log('[VirtualMidiActor] Starting audition...');

  const bpm = input.bpm || 120;
  const barsPerGroove = input.barsPerGroove || DEFAULT_BARS_PER_GROOVE;
  const totalBars = barsPerGroove * 3; // 24 bars total
  let currentGroove: 'A' | 'B' | 'C' = 'A';
  let lastBar = 0;
  let isRunning = true;
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

  // Calculate audition duration: 24 bars × 4 beats × (60000ms / BPM) + 2s buffer
  const beatsPerBar = 4;
  const totalBeats = totalBars * beatsPerBar; // 96 beats
  const msPerBeat = 60000 / bpm;
  const auditionDurationMs = (totalBeats * msPerBeat) + 2000; // Add 2s buffer

  console.log(`[VirtualMidiActor] Audition duration: ${auditionDurationMs}ms (${totalBars} bars at ${bpm} BPM)`);

  // FALLBACK TIMER - fires after calculated duration
  fallbackTimer = setTimeout(() => {
    if (isRunning) {
      console.log('[VirtualMidiActor] FALLBACK: Audition complete (timer)!');
      isRunning = false;
      sendBack({ type: 'AUDITION_COMPLETE' });
    }
  }, auditionDurationMs);

  // Bar change handler
  const onBarChange = (bar: number, _beat: number) => {
    if (!isRunning) return;

    if (bar !== lastBar) {
      lastBar = bar;
      sendBack({ type: 'TICK_BAR' });

      // Detect groove transitions based on bar position
      const grooveB_start = barsPerGroove + 1; // Bar 9
      const grooveC_start = barsPerGroove * 2 + 1; // Bar 17

      if (bar === grooveB_start && currentGroove === 'A') {
        currentGroove = 'B';
        console.log('[VirtualMidiActor] Transitioning to groove B');
        sendBack({ type: 'AUDITION_GROOVE_STARTED', groove: 'B' });
      } else if (bar === grooveC_start && currentGroove === 'B') {
        currentGroove = 'C';
        console.log('[VirtualMidiActor] Transitioning to groove C');
        sendBack({ type: 'AUDITION_GROOVE_STARTED', groove: 'C' });
      }

      // Check if audition is complete (reached final bar) - clear fallback if so
      if (bar >= totalBars) {
        console.log('[VirtualMidiActor] Audition complete (bar count)!');
        isRunning = false;
        if (fallbackTimer) clearTimeout(fallbackTimer);
        sendBack({ type: 'AUDITION_COMPLETE' });
      }
    }
  };

  // Callback when playback completes (from Python controller)
  const onComplete = () => {
    if (isRunning) {
      console.log('[VirtualMidiActor] Audition complete (from Python)!');
      isRunning = false;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      sendBack({ type: 'AUDITION_COMPLETE' });
    }
  };

  // Start playback (non-looping, 24 bars)
  virtualMidi.start(
    { loop: false, bpm: bpm, totalBars: 24 },
    onBarChange,
    onComplete
  ).then(success => {
    if (success && isRunning) {
      console.log('[VirtualMidiActor] Audition started, groove A');
      sendBack({ type: 'AUDITION_GROOVE_STARTED', groove: 'A' });
    } else if (!success) {
      sendBack({ type: 'MIDI_ERROR', error: 'Failed to start audition playback' });
    }
  }).catch(err => {
    sendBack({ type: 'MIDI_ERROR', error: err.message });
  });

  // Cleanup function - stop playback when actor is cancelled
  return () => {
    console.log('[VirtualMidiActor] Stopping audition...');
    isRunning = false;
    if (fallbackTimer) clearTimeout(fallbackTimer);
    virtualMidi.stop().catch(console.error);
  };
});

/**
 * Jamming actor - loops the selected groove indefinitely
 *
 * This actor:
 * 1. Starts playback in loop mode
 * 2. Emits TICK_BAR for each bar played
 *
 * Note: In the current implementation, the Python controller plays all 24 bars
 * and loops. For true single-groove looping, the controller would need modification.
 * For now, we loop the entire 24-bar sequence which still works for jamming.
 *
 * Emits:
 * - TICK_BAR: Each bar change
 * - MIDI_ERROR: On errors
 */
export const virtualMidiJamActor = fromCallback<
  { type: 'TICK_BAR' } | { type: 'MIDI_ERROR'; error: string },
  JamInput
>(({ sendBack, input }) => {
  console.log(`[VirtualMidiActor] Starting jam with groove ${input.groove}...`);

  let isRunning = true;
  let lastBar = 0;

  const onBarChange = (bar: number, _beat: number) => {
    if (!isRunning) return;

    if (bar !== lastBar) {
      lastBar = bar;
      sendBack({ type: 'TICK_BAR' });
    }
  };

  // Start playback in loop mode
  virtualMidi.start(
    { loop: true, bpm: input.bpm },
    onBarChange
  ).then(success => {
    if (!success && isRunning) {
      sendBack({ type: 'MIDI_ERROR', error: 'Failed to start jamming playback' });
    }
  }).catch(err => {
    if (isRunning) {
      sendBack({ type: 'MIDI_ERROR', error: err.message });
    }
  });

  // Cleanup function
  return () => {
    console.log('[VirtualMidiActor] Stopping jam...');
    isRunning = false;
    virtualMidi.stop().catch(console.error);
  };
});

/**
 * Replay actor - plays a single groove for a specified number of bars
 *
 * This actor plays one groove (used for "replay A/B/C" functionality)
 * and emits TICK_BAR events. Does NOT loop - stops after the specified bars.
 *
 * Note: Similar to jamming, this currently plays the full sequence.
 * True single-groove replay would need controller modifications.
 *
 * Emits:
 * - TICK_BAR: Each bar change
 * - REPLAY_COMPLETE: When replay finishes
 * - MIDI_ERROR: On errors
 */
export const virtualMidiReplayActor = fromCallback<
  | { type: 'TICK_BAR' }
  | { type: 'REPLAY_COMPLETE' }
  | { type: 'MIDI_ERROR'; error: string },
  ReplayInput
>(({ sendBack, input }) => {
  console.log(`[VirtualMidiActor] Replaying groove ${input.groove} for ${input.totalBars} bars...`);

  let isRunning = true;
  let barsPlayed = 0;
  let lastBar = 0;

  const onBarChange = (bar: number, _beat: number) => {
    if (!isRunning) return;

    if (bar !== lastBar) {
      lastBar = bar;
      barsPlayed++;
      sendBack({ type: 'TICK_BAR' });

      // Check if we've played enough bars
      if (barsPlayed >= input.totalBars) {
        isRunning = false;
        virtualMidi.stop().then(() => {
          sendBack({ type: 'REPLAY_COMPLETE' });
        }).catch(console.error);
      }
    }
  };

  // Start playback (non-looping)
  virtualMidi.start(
    { loop: false, bpm: input.bpm, totalBars: input.totalBars },
    onBarChange
  ).then(success => {
    if (!success && isRunning) {
      sendBack({ type: 'MIDI_ERROR', error: 'Failed to start replay playback' });
    }
  }).catch(err => {
    if (isRunning) {
      sendBack({ type: 'MIDI_ERROR', error: err.message });
    }
  });

  // Cleanup function
  return () => {
    console.log('[VirtualMidiActor] Stopping replay...');
    isRunning = false;
    virtualMidi.stop().catch(console.error);
  };
});

// ============================================================================
// UTILITY EXPORTS
// ============================================================================

/**
 * Get the bar position for a specific groove slot
 */
export function getGrooveBarPosition(groove: 'A' | 'B' | 'C'): number {
  return virtualMidi.getBarForGroove(groove);
}

/**
 * Check if Virtual MIDI adapter is in simulation mode
 */
export function isSimulationMode(): boolean {
  return virtualMidi.isSimulationMode();
}

/**
 * Get current Virtual MIDI state
 */
export function getVirtualMidiState() {
  return virtualMidi.getState();
}
