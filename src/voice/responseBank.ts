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
// ASK MODE RESPONSES (asking what mode the user wants)
// ============================================================================

export const askModeLines: string[] = [
  "Sup dude, what do you wanna do today?",
  "Hey bro, are we jamming or working on something?",
  "What's the plan, dude? Jam session or writing mode?",
  "Ready to roll! Wanna jam or workshop some ideas?",
  "What are we feeling today, bro? Jam or write?",
];

// ============================================================================
// NO QUERY RESPONSES (when user tries to adjust BPM but no query exists)
// ============================================================================

export const noQueryLines: string[] = [
  "We haven't searched for anything yet, dude. Give me a groove first!",
  "No groove request yet, bro. Tell me what style you want first.",
  "Give me a groove request first, then we can tweak the BPM.",
  "Need a groove to work with first, dude. What are you looking for?",
];

// ============================================================================
// SUGGESTION RESPONSES (when intent is unclear)
// ============================================================================

export const suggestionLines: string[] = [
  "Not sure what you meant, dude.",
  "Didn't catch that, bro.",
  "Hmm, I'm not following.",
  "Say again, dude?",
];

// ============================================================================
// OFFER RESTART RESPONSES (after multiple misunderstandings)
// ============================================================================

export const offerRestartLines: string[] = [
  "Seems like we're having trouble communicating, dude. Say 'new session' to start fresh.",
  "Let's try again from scratch, bro. Say 'new session' when you're ready.",
  "We might need a fresh start, dude. Just say 'new session'.",
];

// ============================================================================
// JAM MODE RESPONSES (confirming jam mode selection)
// ============================================================================

export const jamModeLines: string[] = [
  "Let's jam, dude! What kind of groove are you looking for?",
  "Jam mode it is, bro! Tell me what you need.",
  "Alright, jamming time! What style are we going for?",
];

// ============================================================================
// WRITE MODE RESPONSES (confirming write mode selection - stub for now)
// ============================================================================

export const writeModeLines: string[] = [
  "Writing mode, nice! This feature is coming soon, dude.",
  "Project mode coming soon, bro. For now, let's jam!",
  "Workshop mode is still in the works, dude. Wanna jam instead?",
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
// WHERE ARE WE - State explanations in plain language
// ============================================================================

export const whereAreWeResponses: Record<string, string[]> = {
  idleArmed: [
    "We're just chilling at the main menu, dude. Say 'Animal' to wake me up!",
    "I'm powered on but snoozing, bro. Hit me with 'Animal' to get started.",
    "Main menu vibes, dude. Say my name to activate!",
  ],
  idleListening: [
    "I'm awake and listening, bro! Tell me what you wanna do.",
    "Ready and waiting, dude. What's the plan?",
    "I'm all ears, my dude. What are we doing today?",
  ],
  waitingForMode: [
    "You can tell me if you want to jam or write, my brother in Christ.",
    "Waiting on you, dude. Say 'jam' to groove or 'write' for project mode.",
    "What's it gonna be, bro? Jamming or writing today?",
  ],
  waitingForRequest: [
    "This is the groove request part, you know... where you tell me what to play.",
    "I'm waiting for a groove request, dude. Tell me what vibe you're going for!",
    "Hit me with a groove request, bro! Like 'funky beat at 120 BPM'.",
    "Ready for your groove request, my dude. What style? What tempo?",
  ],
  lookingUpGrooves: [
    "I'm searching for grooves right now, dude. Give me a sec!",
    "Looking up some sick beats for you, bro. Hold tight!",
  ],
  auditioning: [
    "I'm playing through the options for you, dude. A, B, then C. Pick your favorite!",
    "Auditioning grooves right now, bro. Listen up and tell me which one vibes!",
    "We're in audition mode, my dude. Say A, B, or C when you hear the one!",
  ],
  unsureSelection: [
    "Just finished playing A, B, and C, dude. Which one's the vibe? Or say 'more options' for fresh grooves!",
    "Pick one, bro! A, B, or C. Or we can replay them, or find more like these.",
    "Selection time, my dude. A, B, C, replay, or more options. What'll it be?",
  ],
  jamming: [
    "We're jamming, dude! This groove is looping. Say 'pause' for feedback or just vibe out!",
    "Groove is locked in and looping, bro. Say 'pause' if you want to change things up.",
    "We're in jam mode, my dude! Looping your selection. 'Pause' to give feedback or make changes.",
  ],
  feedback: [
    "I'm paused and listening, dude. Speed up, slow down, more options, or try a new request?",
    "Feedback time, bro! You can adjust tempo, ask for more options, or start fresh.",
    "We're in feedback mode, my dude. What do you wanna change? Tempo? New grooves? Different request?",
  ],
  clarifying: [
    "I need a bit more info, dude. Just answer my question and we'll keep rolling!",
    "Almost there, bro! Just need you to clarify something real quick.",
  ],
  replayingOne: [
    "Replaying one of the grooves for you, dude. Listen up!",
    "Playing that one again, bro. Say A, B, or C when you're ready to pick!",
  ],
  projectActive: [
    "We're in project mode, dude! This feature is coming soon though, bro.",
    "Project mode is still cooking, my dude. Say 'new session' to go back to jamming!",
  ],
};

/**
 * Get a random "where are we" response for the current state
 */
export function getWhereAreWeResponse(stateString: string): string {
  // Try exact match first
  if (whereAreWeResponses[stateString]) {
    const responses = whereAreWeResponses[stateString];
    return responses[Math.floor(Math.random() * responses.length)];
  }

  // Try to find a parent state match
  for (const [state, responses] of Object.entries(whereAreWeResponses)) {
    if (stateString.includes(state)) {
      return responses[Math.floor(Math.random() * responses.length)];
    }
  }

  // Fallback
  return "I'm here and ready, dude. Not sure exactly where we are though!";
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Get a response bank by kind
 */
export function getResponseBank(kind: NarrationKind): string[] {
  return responseBanks[kind] || wakeLines;
}
