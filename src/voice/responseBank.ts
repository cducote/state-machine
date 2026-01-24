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
  "Yo, what's up?",
  "What's good, bro?",
  "Hey dude!",
  "What's up?",
  "Ready when you are, bro",
  "I'm all ears, dude",
  "Yeah?",
  "What do you need, dude?",
];

// ============================================================================
// ASK VIBE RESPONSES (after starting a session)
// ============================================================================

export const askVibeLines: string[] = [
  "What's the vibe today, dude?",
  "What's the style, bro?",
  "Tell me what to play, dude",
  "Let's rock bro, how do you want it?",
  "What kind of groove are we feeling?",
  "Hit me with a vibe, dude!",
  "What are we jamming today, bro?",
  "Give me a direction, dude",
  "What sound are we going for?",
];

// ============================================================================
// AUDITION INTRO RESPONSES (before playing candidates)
// ============================================================================

export const auditionIntroLines: string[] = [
  "Check these out, dude",
  "Try these, bro",
  "Let's go!",
  "Here we go, dude!",
  "Listen to these three",
  "Got three options for you, bro",
  "Alright dude, here's what I found",
  "Three grooves coming up",
  "Check it out, dude",
];

// ============================================================================
// UNSURE SELECTION RESPONSES (couldn't understand the selection)
// ============================================================================

export const unsureLines: string[] = [
  "Which one did you like, dude?",
  "A, B, or C, bro?",
  "Which groove caught your ear?",
  "What do you think? Pick A, B, or C",
  "Which one was your favorite, dude?",
  "Let me know which one, bro",
  "Which one should we go with?",
];

// ============================================================================
// FALLBACK ENABLED RESPONSES (after 2 failures)
// ============================================================================

export const fallbackEnabledLines: string[] = [
  "No worries dude, just click one of these buttons",
  "Here bro, pick one with the buttons",
  "Let's make it easy - just tap your choice, dude",
  "Use the buttons below to pick, bro",
  "Go ahead and click your choice, dude",
];

// ============================================================================
// JAMMING RESPONSES (when starting to loop a groove)
// ============================================================================

export const jammingLines: string[] = [
  "Nice choice dude! Let's jam!",
  "Good pick bro! Here we go!",
  "Alright, looping it!",
  "You got it, dude!",
  "Locked in, bro!",
  "Here we go!",
  "On it, dude!",
  "Playing it now!",
];

// ============================================================================
// BARGE IN RESPONSES (when interrupted during jamming)
// ============================================================================

export const bargeInLines: string[] = [
  "Stopped! What's up, dude?",
  "Paused. Need something, bro?",
  "I'm listening, dude",
  "What do you need?",
  "Yeah, bro?",
  "What's up, dude?",
  "Paused",
];

// ============================================================================
// SESSION END RESPONSES
// ============================================================================

export const sessionEndLines: string[] = [
  "Session ended. Catch you later, dude!",
  "Done for now, bro!",
  "Peace out, dude!",
  "Until next time, bro!",
  "Later, dude!",
  "See ya!",
  "Good sesh, bro!",
];

// ============================================================================
// CANDIDATE CALLOUT RESPONSES
// ============================================================================

export const candidateCalloutLines: string[] = [
  "Here are your options, dude",
  "Check these out, bro",
  "Three grooves coming up",
  "Pick one of these, dude",
  "Try these three, bro",
];

// ============================================================================
// AUDITION COMPLETE RESPONSES (after playing all 3 grooves)
// ============================================================================

export const auditionCompleteLines: string[] = [
  "Which one did you prefer, dude?",
  "What do you think? A, B, or C?",
  "Pick your favorite, bro",
  "Which one should we go with?",
  "Want me to play them again?",
  "Let me know which one, or I can replay them",
  "So dude, which one were you feeling?",
  "I was feelin' it too bro, wanna try something else?",
  "Alright, A, B, or C - what's it gonna be?",
];

// ============================================================================
// FEEDBACK RESPONSES (asking for feedback after selection)
// ============================================================================

export const feedbackLines: string[] = [
  "What do you think, dude? Should we change it?",
  "How's that feel, bro? Need any adjustments?",
  "What do you think? Want to tweak anything?",
  "Feeling it? Or should we try something different, dude?",
  "Sound good, bro? Let me know if you want to change it up",
];

// ============================================================================
// CLARIFICATION RESPONSES (missing required info)
// ============================================================================

export const clarifyBpmLines: string[] = [
  "What tempo are we going for, dude?",
  "What BPM do you want, bro?",
  "How fast? Give me a tempo, dude",
  "What speed? Like 100, 120?",
];

export const clarifyPowerHandLines: string[] = [
  "What's the power hand, dude? Hi-hats, ride?",
  "Hi-hats or ride cymbal, bro?",
  "What should I keep the groove on? Hats, ride?",
  "What cymbal pattern, dude? Hi-hats, ride, or something else?",
];

export const clarifyBothLines: string[] = [
  "What tempo and what's the power hand, dude? Like 120 BPM on the hi-hats?",
  "Give me a tempo and cymbal, bro. Like 100 BPM, ride cymbal?",
  "What BPM and what cymbal, dude? Like 120 on the hats?",
];

// ============================================================================
// REPLAY RESPONSES
// ============================================================================

export const replayAllLines: string[] = [
  "Playing all three again, dude",
  "Here they are again, bro",
  "One more time, all three",
  "Replaying them for you, dude",
];

export const replayOneLines: string[] = [
  "Playing that one again, dude",
  "Here it is again, bro",
  "One more time",
  "Replaying it for ya, dude",
];

// ============================================================================
// TEMPO CHANGE RESPONSES
// ============================================================================

export const tempoUpLines: string[] = [
  "Speeding it up, dude!",
  "Going faster, bro",
  "Picking up the tempo",
  "Alright dude, faster tempo",
];

export const tempoDownLines: string[] = [
  "Slowing it down, dude",
  "Taking it down a notch, bro",
  "Dropping the tempo",
  "Going slower, dude",
];

// ============================================================================
// MORE OPTIONS RESPONSES
// ============================================================================

export const moreOptionsLines: string[] = [
  "Let me find some more like that, dude",
  "Got it bro, pulling up more options",
  "Finding similar grooves for ya",
  "More where that came from, coming up",
];

// ============================================================================
// MORE OPTIONS INTRO RESPONSES (acknowledgement before playing new grooves)
// ============================================================================

export const moreOptionsIntroLines: string[] = [
  "No problem dude, check these out",
  "I feel you bro, let's try these",
  "No bigs, let's try something new",
  "Not feeling it? All good my dude",
  "Oh bro, I feel you on that. Time to switch it up",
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
  moreOptionsIntro: moreOptionsIntroLines,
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
