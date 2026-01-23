/**
 * AnimalAI State Machine - The Application Spine
 * 
 * This is the core state machine that drives the entire application.
 * It is designed to be:
 * - Pure: No side effects in the machine definition itself
 * - Deterministic: Same inputs always produce same outputs
 * - Testable: Can be tested without UI or external services
 * - Extensible: Easy to add new states, events, and actors
 * 
 * State Hierarchy:
 * - idleArmed (powered on, not listening)
 * - speaking (LLM narration in progress)
 *   - wake, askVibe, auditionIntro, unsure, jamming, bargeIn, sessionEnd
 * - idleListening (wake word received, awaiting command)
 * - sessionActive (parent state for active jam session)
 *   - waitingForRequest (expecting groove description)
 *   - lookingUpGrooves (async search in progress)
 *   - announceAudition (brief pause before playing)
 *   - auditioning (playing A → B → C)
 *   - unsureSelection (retry/fallback flow)
 *   - jamming (looping selected groove)
 * - error (recoverable error state)
 */

import { setup } from 'xstate';

// Types
import type { AnimalContext, AnimalEvent } from './types';
import { initialContext } from './types';

// Guards
import { guards } from './guards';

// Actions
import { actions } from './actions';

// Actors
import { barTimerActor, announceTimerActor } from '../actors/playbackActor';
import { grooveSearchActor } from '../actors/grooveSearchActor';
import { narrationActor } from '../actors/narrationActor';

// ============================================================================
// MACHINE DEFINITION
// ============================================================================

export const animalMachine = setup({
  types: {
    context: {} as AnimalContext,
    events: {} as AnimalEvent,
  },
  actions,
  guards,
}).createMachine({
  // @ts-ignore - XState v5 types are complex
  id: 'animalVoiceFlow',
  context: initialContext,
  initial: 'idleArmed',
  
  states: {
    // ========================================================================
    // IDLE ARMED - Animal is on but not actively listening
    // ========================================================================
    idleArmed: {
      description: 'Animal is powered on but not listening. Say wake word to activate.',
      entry: ['logEntry'],
      exit: ['logExit'],
      on: {
        WAKE: {
          target: 'speaking.wake',
        },
        // Allow NEW_SESSION without wake word (implicit wake)
        NEW_SESSION: {
          target: 'speaking.askVibe',
          actions: ['initSession'],
        },
        STOP: {
          target: 'idleArmed',
          actions: ['resetContext'],
        },
      },
    },
    
    // ========================================================================
    // SPEAKING - LLM narration in progress
    // ========================================================================
    speaking: {
      description: 'Animal is generating a response via LLM.',
      initial: 'wake', // Required by XState, but we always target specific substates
      
      states: {
        // Wake greeting
        wake: {
          entry: ['logEntry'],
          exit: ['logExit'],
          invoke: {
            src: narrationActor,
            input: () => ({ kind: 'wake' as const }),
            onDone: {
              target: '#animalVoiceFlow.idleListening',
              actions: ['setNarrationLine'],
            },
            onError: {
              target: '#animalVoiceFlow.idleListening',
              actions: ['setWakeLine'], // Fallback
            },
          } as any,
        },
        
        // Ask vibe (after NEW_SESSION)
        askVibe: {
          entry: ['logEntry'],
          exit: ['logExit'],
          invoke: {
            src: narrationActor,
            input: () => ({ kind: 'askVibe' as const }),
            onDone: {
              target: '#animalVoiceFlow.sessionActive.waitingForRequest',
              actions: ['setNarrationLine'],
            },
            onError: {
              target: '#animalVoiceFlow.sessionActive.waitingForRequest',
              actions: ['setAskVibeLine'], // Fallback
            },
          } as any,
        },
        
        // Audition intro (after groove lookup)
        auditionIntro: {
          entry: ['logEntry'],
          exit: ['logExit'],
          invoke: {
            src: narrationActor,
            input: ({ context }: { context: AnimalContext }) => ({ 
              kind: 'auditionIntro' as const,
              candidates: context.candidates,
            }),
            onDone: {
              target: '#animalVoiceFlow.sessionActive.announceAudition',
              actions: ['setNarrationLine'],
            },
            onError: {
              target: '#animalVoiceFlow.sessionActive.announceAudition',
              actions: ['setAuditionIntroLine'], // Fallback
            },
          } as any,
        },
        
        // Unsure prompt
        unsure: {
          entry: ['logEntry'],
          exit: ['logExit'],
          invoke: {
            src: narrationActor,
            input: () => ({ kind: 'unsure' as const }),
            onDone: {
              target: '#animalVoiceFlow.sessionActive.unsureSelection',
              actions: ['setNarrationLine'],
            },
            onError: {
              target: '#animalVoiceFlow.sessionActive.unsureSelection',
              actions: ['setUnsureLine'], // Fallback
            },
          } as any,
        },
        
        // Jamming confirmation
        jamming: {
          entry: ['logEntry'],
          exit: ['logExit'],
          invoke: {
            src: narrationActor,
            input: ({ context }: { context: AnimalContext }) => ({ 
              kind: 'jamming' as const,
              selectedGroove: context.selectedGroove,
            }),
            onDone: {
              target: '#animalVoiceFlow.sessionActive.jamming',
              actions: ['setNarrationLine'],
            },
            onError: {
              target: '#animalVoiceFlow.sessionActive.jamming',
              actions: ['setJammingLine'], // Fallback
            },
          } as any,
        },
        
        // Barge in response
        bargeIn: {
          entry: ['logEntry'],
          exit: ['logExit'],
          invoke: {
            src: narrationActor,
            input: () => ({ kind: 'bargeIn' as const }),
            onDone: {
              target: '#animalVoiceFlow.sessionActive.waitingForRequest',
              actions: ['setNarrationLine'],
            },
            onError: {
              target: '#animalVoiceFlow.sessionActive.waitingForRequest',
              actions: ['setBargeInLine'], // Fallback
            },
          } as any,
        },
        
        // Session end
        sessionEnd: {
          entry: ['logEntry'],
          exit: ['logExit'],
          invoke: {
            src: narrationActor,
            input: () => ({ kind: 'sessionEnd' as const }),
            onDone: {
              target: '#animalVoiceFlow.idleArmed',
              actions: ['setNarrationLine', 'resetContext'],
            },
            onError: {
              target: '#animalVoiceFlow.idleArmed',
              actions: ['setSessionEndLine', 'resetContext'], // Fallback
            },
          } as any,
        },

        // Clarify BPM
        clarifyBpm: {
          entry: ['logEntry'],
          exit: ['logExit'],
          invoke: {
            src: narrationActor,
            input: () => ({ kind: 'clarifyBpm' as const }),
            onDone: {
              target: '#animalVoiceFlow.sessionActive.clarifying',
              actions: ['setNarrationLine'],
            },
            onError: {
              target: '#animalVoiceFlow.sessionActive.clarifying',
              actions: ['setClarifyBpmLine'],
            },
          } as any,
        },

        // Clarify power hand
        clarifyPowerHand: {
          entry: ['logEntry'],
          exit: ['logExit'],
          invoke: {
            src: narrationActor,
            input: () => ({ kind: 'clarifyPowerHand' as const }),
            onDone: {
              target: '#animalVoiceFlow.sessionActive.clarifying',
              actions: ['setNarrationLine'],
            },
            onError: {
              target: '#animalVoiceFlow.sessionActive.clarifying',
              actions: ['setClarifyPowerHandLine'],
            },
          } as any,
        },

        // Clarify both BPM and power hand
        clarifyBoth: {
          entry: ['logEntry'],
          exit: ['logExit'],
          invoke: {
            src: narrationActor,
            input: () => ({ kind: 'clarifyBoth' as const }),
            onDone: {
              target: '#animalVoiceFlow.sessionActive.clarifying',
              actions: ['setNarrationLine'],
            },
            onError: {
              target: '#animalVoiceFlow.sessionActive.clarifying',
              actions: ['setClarifyBothLine'],
            },
          } as any,
        },

        // Audition complete prompt
        auditionComplete: {
          entry: ['logEntry'],
          exit: ['logExit'],
          invoke: {
            src: narrationActor,
            input: () => ({ kind: 'auditionComplete' as const }),
            onDone: {
              target: '#animalVoiceFlow.sessionActive.unsureSelection',
              actions: ['setNarrationLine'],
            },
            onError: {
              target: '#animalVoiceFlow.sessionActive.unsureSelection',
              actions: ['setAuditionCompleteLine'],
            },
          } as any,
        },

        // Feedback prompt (after selection)
        feedback: {
          entry: ['logEntry'],
          exit: ['logExit'],
          invoke: {
            src: narrationActor,
            input: () => ({ kind: 'feedback' as const }),
            onDone: {
              target: '#animalVoiceFlow.sessionActive.feedback',
              actions: ['setNarrationLine'],
            },
            onError: {
              target: '#animalVoiceFlow.sessionActive.feedback',
              actions: ['setFeedbackLine'],
            },
          } as any,
        },

        // Tempo up confirmation
        tempoUp: {
          entry: ['logEntry'],
          exit: ['logExit'],
          invoke: {
            src: narrationActor,
            input: () => ({ kind: 'tempoUp' as const }),
            onDone: {
              target: '#animalVoiceFlow.sessionActive.jamming',
              actions: ['setNarrationLine'],
            },
            onError: {
              target: '#animalVoiceFlow.sessionActive.jamming',
              actions: ['setTempoUpLine'],
            },
          } as any,
        },

        // Tempo down confirmation
        tempoDown: {
          entry: ['logEntry'],
          exit: ['logExit'],
          invoke: {
            src: narrationActor,
            input: () => ({ kind: 'tempoDown' as const }),
            onDone: {
              target: '#animalVoiceFlow.sessionActive.jamming',
              actions: ['setNarrationLine'],
            },
            onError: {
              target: '#animalVoiceFlow.sessionActive.jamming',
              actions: ['setTempoDownLine'],
            },
          } as any,
        },

        // More options confirmation
        moreOptions: {
          entry: ['logEntry'],
          exit: ['logExit'],
          invoke: {
            src: narrationActor,
            input: () => ({ kind: 'moreOptions' as const }),
            onDone: {
              target: '#animalVoiceFlow.sessionActive.lookingUpGrooves',
              actions: ['setNarrationLine', 'excludeCurrentCandidates'],
            },
            onError: {
              target: '#animalVoiceFlow.sessionActive.lookingUpGrooves',
              actions: ['setMoreOptionsLine', 'excludeCurrentCandidates'],
            },
          } as any,
        },
      },
    },
    
    // ========================================================================
    // IDLE LISTENING - Wake word received, awaiting command
    // ========================================================================
    idleListening: {
      description: 'Animal is listening and ready for a command.',
      entry: ['logEntry'],
      exit: ['logExit'],
      on: {
        NEW_SESSION: {
          target: 'speaking.askVibe',
          actions: ['initSession'],
        },
        END_SESSION: {
          target: 'speaking.sessionEnd',
        },
        STOP: {
          target: 'idleArmed',
          actions: ['resetContext'],
        },
      },
    },
    
    // ========================================================================
    // SESSION ACTIVE - Hierarchical state for jam session
    // ========================================================================
    sessionActive: {
      description: 'Active jam session in progress.',
      initial: 'waitingForRequest',
      
      // Events that can exit from any substate
      on: {
        NEW_SESSION: {
          target: 'speaking.askVibe',
          actions: ['initSession'],
        },
        END_SESSION: {
          target: 'speaking.sessionEnd',
        },
        STOP: {
          target: 'idleArmed',
          actions: ['resetContext'],
        },
      },
      
      states: {
        // ----------------------------------------------------------------------
        // WAITING FOR REQUEST - Expecting groove description
        // ----------------------------------------------------------------------
        waitingForRequest: {
          description: 'Waiting for user to describe the groove they want.',
          entry: ['logEntry'],
          exit: ['logExit'],
          on: {
            SUBMIT_REQUEST: {
              target: 'lookingUpGrooves',
              actions: ['storeRequestPrompt'],
            },
            // When BPM or power hand is missing, go to clarification
            NEEDS_CLARIFICATION: [
              {
                guard: 'missingBoth',
                target: '#animalVoiceFlow.speaking.clarifyBoth',
                actions: ['storePendingFilter'],
              },
              {
                guard: 'missingBpm',
                target: '#animalVoiceFlow.speaking.clarifyBpm',
                actions: ['storePendingFilter'],
              },
              {
                guard: 'missingPowerHand',
                target: '#animalVoiceFlow.speaking.clarifyPowerHand',
                actions: ['storePendingFilter'],
              },
            ],
          },
        },

        // ----------------------------------------------------------------------
        // CLARIFYING - Waiting for missing BPM or power hand
        // ----------------------------------------------------------------------
        clarifying: {
          description: 'Waiting for user to provide missing BPM or power hand.',
          entry: ['logEntry'],
          exit: ['logExit'],
          on: {
            CLARIFY_ANSWER: [
              {
                guard: 'filterNowComplete',
                target: 'lookingUpGrooves',
                actions: ['mergeClarifyAnswer', 'applyFilterDefaults'],
              },
              {
                guard: 'stillMissingBpm',
                target: '#animalVoiceFlow.speaking.clarifyBpm',
                actions: ['mergeClarifyAnswer'],
              },
              {
                guard: 'stillMissingPowerHand',
                target: '#animalVoiceFlow.speaking.clarifyPowerHand',
                actions: ['mergeClarifyAnswer'],
              },
            ],
          },
        },
        
        // ----------------------------------------------------------------------
        // LOOKING UP GROOVES - Async search in progress
        // ----------------------------------------------------------------------
        lookingUpGrooves: {
          description: 'Searching for matching grooves...',
          entry: ['logEntry', 'clearAnimalLine'],
          exit: ['logExit'],
          invoke: {
            src: grooveSearchActor,
            input: ({ context }: { context: AnimalContext }) => ({
              prompt: context.requestPrompt || '',
              tempoBpm: context.tempoBpm,
            }),
            onDone: {
              target: '#animalVoiceFlow.speaking.auditionIntro',
              actions: ['storeCandidates'],
            },
            onError: {
              target: '#animalVoiceFlow.error',
              actions: ['storeError'],
            },
          } as any,
        },
        
        // ----------------------------------------------------------------------
        // ANNOUNCE AUDITION - Brief pause before playing
        // ----------------------------------------------------------------------
        announceAudition: {
          description: 'Animal announces the audition is starting.',
          entry: ['logEntry'],
          exit: ['logExit'],
          invoke: {
            src: announceTimerActor,
          } as any,
          on: {
            ANNOUNCE_DONE: {
              target: 'auditioning',
              actions: ['initAudition'],
            },
          },
        },
        
        // ----------------------------------------------------------------------
        // AUDITIONING - Playing through A, B, C (4 bars each)
        // ----------------------------------------------------------------------
        auditioning: {
          description: 'Playing through grooves A → B → C. You can interrupt to select.',
          entry: ['logEntry'],
          exit: ['logExit'],
          invoke: {
            src: barTimerActor,
          } as any,
          on: {
            TICK_BAR: {
              target: 'auditioning',
              actions: ['decrementBars'],
            },
            // Interrupt and select during audition
            SELECT_GROOVE: {
              target: '#animalVoiceFlow.speaking.jamming',
              actions: ['selectGroove'],
            },
            // Handle unclear utterance
            UNCLEAR_UTTERANCE: {
              target: '#animalVoiceFlow.speaking.unsure',
              actions: ['incrementUnsure'],
            },
            BARGE_IN: {
              target: '#animalVoiceFlow.speaking.bargeIn',
              actions: ['stopPlayback'],
            },
          },
          always: [
            {
              guard: 'shouldNextGroove',
              target: 'auditioning',
              actions: ['nextGroove'],
            },
            {
              guard: 'auditionComplete',
              target: '#animalVoiceFlow.speaking.auditionComplete',
              description: 'Audition finished without selection, prompt for choice',
            },
          ],
        },
        
        // ----------------------------------------------------------------------
        // UNSURE SELECTION - Retry or fallback flow
        // ----------------------------------------------------------------------
        unsureSelection: {
          description: 'Animal could not understand selection. Retry or use fallback buttons.',
          entry: ['logEntry'],
          exit: ['logExit'],
          on: {
            SELECT_GROOVE: {
              target: '#animalVoiceFlow.speaking.jamming',
              actions: ['selectGroove', 'setSessionTempoFromGroove'],
            },
            FALLBACK_SELECT: {
              target: '#animalVoiceFlow.speaking.jamming',
              actions: ['selectGroove', 'setSessionTempoFromGroove'],
            },
            // New request/modification - re-search with new criteria
            SUBMIT_REQUEST: {
              target: 'lookingUpGrooves',
              actions: ['storeRequestPrompt', 'clearExcludedGrooves'],
            },
            // Replay all grooves
            REPLAY_ALL: {
              target: 'announceAudition',
              actions: ['setReplayAllLine'],
            },
            // Replay specific groove
            REPLAY_ONE: {
              target: 'replayingOne',
              actions: ['setReplayGroove'],
            },
            // Get more options (excludes current candidates)
            // Use preloaded results if available, otherwise do fresh search
            MORE_OPTIONS: [
              {
                guard: 'hasPreloadedMoreOptions',
                target: 'announceAudition',
                actions: ['usePreloadedMoreOptions'],
              },
              {
                target: '#animalVoiceFlow.speaking.moreOptions',
              },
            ],
            // Adjust BPM and re-search
            // Use preloaded results if available, otherwise do fresh search
            BPM_UP: [
              {
                guard: 'hasPreloadedBpmUp',
                target: 'announceAudition',
                actions: ['usePreloadedBpmUp'],
              },
              {
                target: 'lookingUpGrooves',
                actions: ['increaseSearchBpm', 'excludeCurrentCandidates'],
              },
            ],
            BPM_DOWN: [
              {
                guard: 'hasPreloadedBpmDown',
                target: 'announceAudition',
                actions: ['usePreloadedBpmDown'],
              },
              {
                target: 'lookingUpGrooves',
                actions: ['decreaseSearchBpm', 'excludeCurrentCandidates'],
              },
            ],
            // Another unclear utterance
            UNCLEAR_UTTERANCE: [
              {
                guard: 'fallbackNotEnabled',
                target: 'unsureSelection',
                actions: ['incrementUnsure', 'setFallbackLine'],
              },
              {
                guard: 'shouldEnableFallback',
                target: 'unsureSelection',
                // Already at fallback, just stay
              },
            ],
            BARGE_IN: {
              target: '#animalVoiceFlow.speaking.bargeIn',
              actions: ['stopPlayback'],
            },
          },
          // Check on entry if we should enable fallback
          always: {
            guard: 'shouldEnableFallback',
            actions: ['enableFallback'],
          } as any,
        },

        // ----------------------------------------------------------------------
        // REPLAYING ONE - Replay a specific groove 4 times then go to feedback
        // ----------------------------------------------------------------------
        replayingOne: {
          description: 'Replaying a specific groove before feedback.',
          entry: ['logEntry', 'initReplayBars'],
          exit: ['logExit'],
          invoke: {
            src: barTimerActor,
          } as any,
          on: {
            TICK_BAR: {
              target: 'replayingOne',
              actions: ['decrementBars'],
            },
            SELECT_GROOVE: {
              target: '#animalVoiceFlow.speaking.jamming',
              actions: ['selectGroove', 'setSessionTempoFromGroove'],
            },
            BARGE_IN: {
              target: '#animalVoiceFlow.speaking.feedback',
              actions: ['stopPlayback'],
            },
          },
          always: {
            guard: 'replayComplete',
            target: '#animalVoiceFlow.speaking.feedback',
          },
        },
        
        // ----------------------------------------------------------------------
        // JAMMING - Looping selected groove indefinitely
        // ----------------------------------------------------------------------
        jamming: {
          description: 'Looping selected groove. Use BARGE_IN to pause.',
          entry: ['logEntry'],
          exit: ['logExit'],
          invoke: {
            src: barTimerActor,
          } as any,
          on: {
            TICK_BAR: {
              target: 'jamming',
              actions: ['incrementLoopBars'],
            },
            BARGE_IN: {
              target: '#animalVoiceFlow.speaking.feedback',
              actions: ['stopPlayback'],
              description: 'Pause loop and go to feedback',
            },
            TEMPO_UP: {
              target: '#animalVoiceFlow.speaking.tempoUp',
              actions: ['increaseSessionTempo'],
            },
            TEMPO_DOWN: {
              target: '#animalVoiceFlow.speaking.tempoDown',
              actions: ['decreaseSessionTempo'],
            },
          },
          // Auto-stop after 200 bars (safety limit)
          always: {
            guard: 'maxLoopReached',
            target: '#animalVoiceFlow.idleArmed',
            actions: ['resetContext'],
          },
        },

        // ----------------------------------------------------------------------
        // FEEDBACK - Collecting feedback after groove selection
        // ----------------------------------------------------------------------
        feedback: {
          description: 'Collecting feedback. User can adjust tempo or request more options.',
          entry: ['logEntry'],
          exit: ['logExit'],
          on: {
            TEMPO_UP: {
              target: '#animalVoiceFlow.speaking.tempoUp',
              actions: ['increaseSessionTempo'],
            },
            TEMPO_DOWN: {
              target: '#animalVoiceFlow.speaking.tempoDown',
              actions: ['decreaseSessionTempo'],
            },
            // Use preloaded results if available, otherwise do fresh search
            MORE_OPTIONS: [
              {
                guard: 'hasPreloadedMoreOptions',
                target: 'announceAudition',
                actions: ['usePreloadedMoreOptions'],
              },
              {
                target: '#animalVoiceFlow.speaking.moreOptions',
              },
            ],
            // Adjust BPM and re-search
            // Use preloaded results if available, otherwise do fresh search
            BPM_UP: [
              {
                guard: 'hasPreloadedBpmUp',
                target: 'announceAudition',
                actions: ['usePreloadedBpmUp'],
              },
              {
                target: 'lookingUpGrooves',
                actions: ['increaseSearchBpm', 'excludeCurrentCandidates'],
              },
            ],
            BPM_DOWN: [
              {
                guard: 'hasPreloadedBpmDown',
                target: 'announceAudition',
                actions: ['usePreloadedBpmDown'],
              },
              {
                target: 'lookingUpGrooves',
                actions: ['decreaseSearchBpm', 'excludeCurrentCandidates'],
              },
            ],
            SUBMIT_REQUEST: {
              target: 'lookingUpGrooves',
              actions: ['storeRequestPrompt', 'clearExcludedGrooves'],
            },
            // Resume jamming if they like it
            SELECT_GROOVE: {
              target: '#animalVoiceFlow.speaking.jamming',
              actions: ['selectGroove'],
            },
            // Go back to waiting for a completely new request
            BARGE_IN: {
              target: 'waitingForRequest',
            },
          },
        },
      },
    },
    
    // ========================================================================
    // ERROR - Recoverable error state
    // ========================================================================
    error: {
      description: 'An error occurred. Can recover with NEW_SESSION or STOP.',
      entry: ['logEntry'],
      exit: ['logExit'],
      on: {
        NEW_SESSION: {
          target: 'speaking.askVibe',
          actions: ['initSession'],
        },
        STOP: {
          target: 'idleArmed',
          actions: ['resetContext'],
        },
      },
    },
  },
} as any);

// ============================================================================
// RE-EXPORTS for convenience
// ============================================================================

export type { AnimalContext, AnimalEvent, Candidate, GrooveId } from './types';
export { initialContext } from './types';
