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
              target: '#animalVoiceFlow.speaking.unsure',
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
              actions: ['selectGroove'],
            },
            FALLBACK_SELECT: {
              target: '#animalVoiceFlow.speaking.jamming',
              actions: ['selectGroove'],
            },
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
              target: '#animalVoiceFlow.speaking.bargeIn',
              actions: ['stopPlayback'],
              description: 'Pause loop and return to listening',
            },
          },
          // Auto-stop after 200 bars (safety limit)
          always: {
            guard: 'maxLoopReached',
            target: '#animalVoiceFlow.idleArmed',
            actions: ['resetContext'],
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
