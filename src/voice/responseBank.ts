/**
 * Response Bank - Fallback spoken lines for Animal
 * 
 * These arrays provide deterministic fallback responses when:
 * - LLM narration is disabled
 * - LLM request times out
 * - LLM response is invalid
 * 
 * Used by both the NarrationActor and direct machine actions.
 */

import type { NarrationKind } from '../machine/types';

// ============================================================================
// WAKE WORD RESPONSES
// ============================================================================

export const wakeLines: string[] = [
  "Sup dude?",
  "Yo!",
  "What's good?",
  "Hey!",
  "What's up?",
  "Ready when you are!",
  "I'm listening!",
  "Yeah?",
  "What do you need?",
];

// ============================================================================
// ASK VIBE RESPONSES (after starting a session)
// ============================================================================

export const askVibeLines: string[] = [
  "What's the vibe today?",
  "What's the style?",
  "Tell me what to play brother",
  "Let's rock dude, how do you want it?",
  "What kind of groove are we feeling?",
  "Hit me with a vibe!",
  "What are we jamming today?",
  "Give me a direction",
  "What sound are we going for?",
];

// ============================================================================
// AUDITION INTRO RESPONSES (before playing candidates)
// ============================================================================

export const auditionIntroLines: string[] = [
  "Check these out",
  "Try these",
  "Let's go!",
  "Here we go!",
  "Listen to these three",
  "Got three options for you",
  "Alright, here's what I found",
  "Three grooves coming up",
  "Check it out",
];

// ============================================================================
// UNSURE SELECTION RESPONSES (couldn't understand the selection)
// ============================================================================

export const unsureLines: string[] = [
  "Sorry dude, I couldn't understand you",
  "Which one did you like? I can't hear you good brother",
  "Say again? A, B, or C?",
  "Didn't catch that, which groove?",
  "One more time? Which one do you want?",
  "Hmm, not sure which one you meant",
  "Which one was that?",
  "A, B, or C?",
];

// ============================================================================
// FALLBACK ENABLED RESPONSES (after 2 failures)
// ============================================================================

export const fallbackEnabledLines: string[] = [
  "No worries, just click one of these buttons",
  "Here, pick one with the buttons",
  "Let's make it easy - just tap your choice",
  "Use the buttons below to pick",
  "Go ahead and click your choice",
];

// ============================================================================
// JAMMING RESPONSES (when starting to loop a groove)
// ============================================================================

export const jammingLines: string[] = [
  "Nice choice! Let's jam!",
  "Good pick! Here we go!",
  "Alright, looping it!",
  "You got it!",
  "Locked in!",
  "Here we go!",
  "On it!",
  "Playing it now!",
];

// ============================================================================
// BARGE IN RESPONSES (when interrupted during jamming)
// ============================================================================

export const bargeInLines: string[] = [
  "Stopped! What's up?",
  "Paused. Need something?",
  "I'm listening",
  "What do you need?",
  "Yeah?",
  "What's up?",
  "Paused",
];

// ============================================================================
// SESSION END RESPONSES
// ============================================================================

export const sessionEndLines: string[] = [
  "Session ended. Catch you later!",
  "Done for now!",
  "Peace out!",
  "Until next time!",
  "Later!",
  "See ya!",
  "Good sesh!",
];

// ============================================================================
// CANDIDATE CALLOUT RESPONSES
// ============================================================================

export const candidateCalloutLines: string[] = [
  "Here are your options",
  "Check these out",
  "Three grooves coming up",
  "Pick one of these",
  "Try these three",
];

// ============================================================================
// RESPONSE BANK MAP
// ============================================================================

export const responseBanks: Record<NarrationKind, string[]> = {
  wake: wakeLines,
  askVibe: askVibeLines,
  auditionIntro: auditionIntroLines,
  unsure: unsureLines,
  fallback: fallbackEnabledLines,
  jamming: jammingLines,
  bargeIn: bargeInLines,
  sessionEnd: sessionEndLines,
  candidateCallout: candidateCalloutLines,
};

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Get a response bank by kind
 */
export function getResponseBank(kind: NarrationKind): string[] {
  return responseBanks[kind] || wakeLines;
}
