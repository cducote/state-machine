/**
 * Speaking State Helper
 *
 * Utility functions to check if Animal is currently speaking
 * based on the state machine's speaking parallel state.
 */

import type { StateValue } from 'xstate';

/**
 * Check if Animal is currently speaking based on snapshot state
 *
 * @param stateValue - The state value from snapshot.value
 * @returns true if any speaking substate is active
 */
export function isSpeaking(stateValue: StateValue): boolean {
  // Check if any speaking substate is active
  if (typeof stateValue === 'object' && 'speaking' in stateValue) {
    const speakingState = stateValue.speaking;
    // Any non-empty speaking substate means Animal is speaking
    return speakingState !== undefined && speakingState !== null;
  }
  return false;
}

/**
 * Get the current speaking substate name
 *
 * @param stateValue - The state value from snapshot.value
 * @returns The name of the speaking substate or null
 */
export function getSpeakingSubstate(stateValue: StateValue): string | null {
  if (typeof stateValue === 'object' && 'speaking' in stateValue) {
    const speakingState = stateValue.speaking;
    if (typeof speakingState === 'string') {
      return speakingState;
    }
  }
  return null;
}
