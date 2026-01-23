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
  "Which one did you like?",
  "A, B, or C?",
  "Which groove caught your ear?",
  "What do you think? Pick A, B, or C",
  "Which one was your favorite?",
  "Let me know which one",
  "Which one should we go with?",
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
// AUDITION COMPLETE RESPONSES (after playing all 3 grooves)
// ============================================================================

export const auditionCompleteLines: string[] = [
  "Which one did you prefer?",
  "What do you think? A, B, or C?",
  "Pick your favorite",
  "Which one should we go with?",
  "Want me to play them again?",
  "Let me know which one, or I can replay them",
];

// ============================================================================
// FEEDBACK RESPONSES (asking for feedback after selection)
// ============================================================================

export const feedbackLines: string[] = [
  "What do you think? Should we change it?",
  "How's that feel? Need any adjustments?",
  "What do you think? Want to tweak anything?",
  "Feeling it? Or should we try something different?",
  "Sound good? Let me know if you want to change it up",
];

// ============================================================================
// CLARIFICATION RESPONSES (missing required info)
// ============================================================================

export const clarifyBpmLines: string[] = [
  "What tempo are we going for?",
  "What BPM do you want?",
  "How fast? Give me a tempo",
  "What speed? Like 100, 120?",
];

export const clarifyPowerHandLines: string[] = [
  "What's the power hand? Hi-hats, ride?",
  "Hi-hats or ride cymbal?",
  "What should I keep the groove on? Hats, ride?",
  "What cymbal pattern? Hi-hats, ride, or something else?",
];

export const clarifyBothLines: string[] = [
  "What tempo and what's the power hand? Like 120 BPM on the hi-hats?",
  "Give me a tempo and cymbal. Like 100 BPM, ride cymbal?",
  "What BPM and what cymbal? Like 120 on the hats?",
];

// ============================================================================
// REPLAY RESPONSES
// ============================================================================

export const replayAllLines: string[] = [
  "Playing all three again",
  "Here they are again",
  "One more time, all three",
  "Replaying them for you",
];

export const replayOneLines: string[] = [
  "Playing that one again",
  "Here it is again",
  "One more time",
  "Replaying it",
];

// ============================================================================
// TEMPO CHANGE RESPONSES
// ============================================================================

export const tempoUpLines: string[] = [
  "Speeding it up!",
  "Going faster",
  "Picking up the tempo",
  "Alright, faster tempo",
];

export const tempoDownLines: string[] = [
  "Slowing it down",
  "Taking it down a notch",
  "Dropping the tempo",
  "Going slower",
];

// ============================================================================
// MORE OPTIONS RESPONSES
// ============================================================================

export const moreOptionsLines: string[] = [
  "Let me find some more like that",
  "Got it, pulling up more options",
  "Finding similar grooves",
  "More where that came from, coming up",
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
  auditionComplete: auditionCompleteLines,
  feedback: feedbackLines,
  clarifyBpm: clarifyBpmLines,
  clarifyPowerHand: clarifyPowerHandLines,
  clarifyBoth: clarifyBothLines,
  replayAll: replayAllLines,
  replayOne: replayOneLines,
  tempoUp: tempoUpLines,
  tempoDown: tempoDownLines,
  moreOptions: moreOptionsLines,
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
