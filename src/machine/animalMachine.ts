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
import { loadGroovesActor } from '../actors/logicProActor';
import { virtualMidiLoadActor, virtualMidiAuditionActor, virtualMidiJamActor } from '../actors/virtualMidiActor';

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

  // Global event handlers - run in any state without changing state
  on: {
    // Store all utterances for chat history display
    // This is a "self-transition" that just runs an action without changing state
    VOICE_UTTERANCE: {
      actions: ['storeUtterance'],
    },
  },

  states: {
    // ========================================================================
    // IDLE ARMED - Animal is on but not actively listening
    // ========================================================================
    idleArmed: {
      description: 'Animal is powered on but not listening. Say wake word to activate.',
      entry: ['logEntry'],
      exit: ['logExit'],
      on: {
        WAKE: [
          {
            guard: 'isConfigValid',
            target: 'speaking.wake',
          },
          {
            // Config invalid - stay in idleArmed and prompt user to configure
            actions: ['setNeedsSetupLine'],
          },
        ],
        // Allow NEW_SESSION without wake word (implicit wake)
        NEW_SESSION: [
          {
            guard: 'isConfigValid',
            target: 'speaking.askVibe',
            actions: ['initSession'],
          },
          {
            // Config invalid - stay in idleArmed and prompt user to configure
            actions: ['setNeedsSetupLine'],
          },
        ],
        STOP: {
          target: 'idleArmed',
          actions: ['resetContext'],
        },
        // Always respond - tell user to wake Animal
        UNCLEAR_UTTERANCE: {
          actions: ['setWakePromptLine'],
        },
        // Where are we - explain current state
        WHERE_ARE_WE: {
          actions: ['setWhereAreWeIdleArmedLine'],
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
              target: '#animalVoiceFlow.waitingForMode',
              actions: ['setNarrationLine'],
            },
            onError: {
              target: '#animalVoiceFlow.waitingForMode',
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

        // More options confirmation (for non-preloaded path - searching)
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

        // More options intro (for preloaded path - immediate playback)
        moreOptionsIntro: {
          entry: ['logEntry'],
          exit: ['logExit'],
          invoke: {
            src: narrationActor,
            input: () => ({ kind: 'moreOptionsIntro' as const }),
            onDone: {
              target: '#animalVoiceFlow.sessionActive.announceAudition',
              actions: ['setNarrationLine'],
            },
            onError: {
              target: '#animalVoiceFlow.sessionActive.announceAudition',
              actions: ['setMoreOptionsIntroLine'],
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
        // Always respond to unclear utterances
        UNCLEAR_UTTERANCE: {
          actions: ['setSuggestionLine'],
        },
        // Where are we - explain current state
        WHERE_ARE_WE: {
          actions: ['setWhereAreWeIdleListeningLine'],
        },
      },
    },

    // ========================================================================
    // WAITING FOR MODE - User chooses Jam or Write mode
    // ========================================================================
    waitingForMode: {
      description: 'Waiting for user to choose Jam or Write mode',
      entry: ['logEntry', 'setAskModeLine'],
      exit: ['logExit'],
      on: {
        SELECT_JAM_MODE: {
          target: '#animalVoiceFlow.speaking.askVibe',
          actions: ['setModeJam', 'initSession', 'resetMissedIntent'],
        },
        SELECT_WRITE_MODE: {
          target: '#animalVoiceFlow.projectActive.waitingForProject',
          actions: ['setModeWrite', 'resetMissedIntent'],
        },
        UNCLEAR_UTTERANCE: [
          {
            guard: 'shouldOfferRestart',
            actions: ['incrementMissedIntent', 'setOfferRestartLine'],
          },
          {
            actions: ['incrementMissedIntent', 'setSuggestionLine'],
          },
        ],
        STOP: {
          target: '#animalVoiceFlow.idleArmed',
          actions: ['resetContext'],
        },
        // Where are we - explain current state
        WHERE_ARE_WE: {
          actions: ['setWhereAreWeWaitingForModeLine'],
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
        // BARGE_IN works from any session substate - goes to feedback
        BARGE_IN: {
          target: '.feedback',
          actions: ['stopPlayback', 'respondToBargeIn'],
        },
        // UNCLEAR_UTTERANCE - always respond, never leave user hanging
        UNCLEAR_UTTERANCE: [
          {
            guard: 'shouldOfferRestart',
            actions: ['incrementMissedIntent', 'setOfferRestartLine'],
          },
          {
            actions: ['incrementMissedIntent', 'setSuggestionLine'],
          },
        ],
        // WHERE_ARE_WE - generic session response (overridden in specific substates)
        WHERE_ARE_WE: {
          actions: ['setWhereAreWeGenericLine'],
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
            // BPM adjustment on existing query
            ADJUST_QUERY_BPM: [
              {
                guard: 'hasCurrentQuery',
                target: 'lookingUpGrooves',
                actions: ['adjustQueryBpm', 'excludeCurrentCandidates', 'resetMissedIntent'],
              },
              {
                actions: ['setNoQueryLine'],
              },
            ],
            SET_QUERY_BPM: [
              {
                guard: 'hasCurrentQuery',
                target: 'lookingUpGrooves',
                actions: ['setQueryBpm', 'excludeCurrentCandidates', 'resetMissedIntent'],
              },
              {
                actions: ['setNoQueryLine'],
              },
            ],
            // Handle unclear utterance
            UNCLEAR_UTTERANCE: [
              {
                guard: 'shouldOfferRestart',
                actions: ['incrementMissedIntent', 'setOfferRestartLine'],
              },
              {
                actions: ['incrementMissedIntent', 'setSuggestionLine'],
              },
            ],
            // Where are we - explain current state
            WHERE_ARE_WE: {
              actions: ['setWhereAreWeWaitingForRequestLine'],
            },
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
            // Where are we - explain current state
            WHERE_ARE_WE: {
              actions: ['setWhereAreWeClarifyingLine'],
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
              excludeIds: context.excludedGrooveIds,
            }),
            onDone: [
              {
                guard: 'isLogicProEnabled',
                target: 'loadingToLogicPro',
                actions: ['storeCandidates'],
              },
              {
                guard: 'isVirtualMidiEnabled',
                target: 'loadingVirtualMidi',
                actions: ['storeCandidates'],
              },
              {
                target: '#animalVoiceFlow.speaking.auditionIntro',
                actions: ['storeCandidates'],
              },
            ],
            onError: {
              target: '#animalVoiceFlow.error',
              actions: ['storeError'],
            },
          } as any,
        },

        // ----------------------------------------------------------------------
        // LOADING TO LOGIC PRO - Loading MIDI files into Logic Pro
        // ----------------------------------------------------------------------
        loadingToLogicPro: {
          description: 'Loading MIDI files into Logic Pro...',
          entry: ['logEntry', 'setLoadingLogicProLine'],
          exit: ['logExit'],
          invoke: {
            src: loadGroovesActor,
            input: ({ context }: { context: AnimalContext }) => ({
              midiPaths: [
                context.candidates?.[0]?.localPath || '',
                context.candidates?.[1]?.localPath || '',
                context.candidates?.[2]?.localPath || '',
              ] as [string, string, string],
              // Use the BPM from the user's request, not the groove's native BPM
              tempo: context.searchLog?.filter?.bpm || context.sessionTempo || context.tempoBpm,
            }),
            onDone: {
              target: '#animalVoiceFlow.speaking.auditionIntro',
              actions: ['setLogicProGroovesLoaded'],
            },
            onError: {
              target: '#animalVoiceFlow.error',
              actions: ['storeLogicProError'],
            },
          } as any,
        },

        // ----------------------------------------------------------------------
        // LOADING VIRTUAL MIDI - Loading MIDI files into Virtual MIDI controller
        // ----------------------------------------------------------------------
        loadingVirtualMidi: {
          description: 'Loading MIDI files into Virtual MIDI controller...',
          entry: ['logEntry', 'setLoadingVirtualMidiLine'],
          exit: ['logExit'],
          invoke: {
            src: virtualMidiLoadActor,
            input: ({ context }: { context: AnimalContext }) => ({
              midiPaths: [
                context.candidates?.[0]?.localPath || '',
                context.candidates?.[1]?.localPath || '',
                context.candidates?.[2]?.localPath || '',
              ] as [string, string, string],
              // Use the BPM from the user's request
              bpm: context.searchLog?.filter?.bpm || context.sessionTempo || context.tempoBpm,
              // Include pack info for note remapping (use first candidate's pack)
              packId: context.candidates?.[0]?.packId,
              packName: context.candidates?.[0]?.packName,
            }),
            onDone: {
              target: '#animalVoiceFlow.speaking.auditionIntro',
              actions: ['setVirtualMidiLoaded'],
            },
            onError: {
              target: '#animalVoiceFlow.error',
              actions: ['storeVirtualMidiError'],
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
        // AUDITIONING - Playing through A, B, C (8 bars each)
        // ----------------------------------------------------------------------
        auditioning: {
          description: 'Playing through grooves A → B → C. You can interrupt to select.',
          entry: [
            'logEntry',
            ({ context }: { context: AnimalContext }) => {
              console.log('[Machine] auditioning entry - actor selection:', {
                virtualMidiEnabled: context.virtualMidiConfig?.enabled,
                usingActor: context.virtualMidiConfig?.enabled ? 'virtualMidiAuditionActor' : 'barTimerActor',
                bpm: context.searchLog?.filter?.bpm || context.sessionTempo || context.tempoBpm,
                candidates: context.candidates?.map(c => c.localPath),
              });
            },
          ],
          exit: ['logExit', 'setVirtualMidiStopped'],
          // Use initial state to select which actor to invoke
          initial: 'selectingActor',
          states: {
            selectingActor: {
              always: [
                {
                  guard: 'isVirtualMidiEnabled',
                  target: 'virtualMidiPlayback',
                },
                {
                  target: 'simulatedPlayback',
                },
              ],
            },
            virtualMidiPlayback: {
              invoke: {
                src: virtualMidiAuditionActor,
                input: ({ context }: { context: AnimalContext }) => ({
                  bpm: context.searchLog?.filter?.bpm || context.sessionTempo || context.tempoBpm,
                  barsPerGroove: context.virtualMidiConfig?.barsPerGroove || 8,
                }),
              },
            },
            simulatedPlayback: {
              invoke: {
                src: barTimerActor,
              },
            },
          },
          on: {
            TICK_BAR: {
              // Stay in current state, just decrement bars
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
            // Virtual MIDI groove transition events
            AUDITION_GROOVE_STARTED: {
              // Just log, the bar counting handles the actual transition
              actions: [() => console.log('[Machine] Groove started event received')],
            },
            // Virtual MIDI audition complete - all 3 grooves played
            AUDITION_COMPLETE: {
              target: '#animalVoiceFlow.speaking.auditionComplete',
              actions: [() => console.log('[Machine] Audition complete event received')],
            },
            // Virtual MIDI error handling
            MIDI_ERROR: {
              target: '#animalVoiceFlow.error',
              actions: ['storeVirtualMidiError'],
            },
            // Where are we - explain current state
            WHERE_ARE_WE: {
              actions: ['setWhereAreWeAuditioningLine'],
            },
          },
          always: [
            {
              guard: 'shouldNextGroove',
              // Stay in current playback state, just advance groove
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
                target: '#animalVoiceFlow.speaking.moreOptionsIntro',
                actions: ['usePreloadedMoreOptions'],
              },
              {
                target: '#animalVoiceFlow.speaking.moreOptions',
              },
            ],
            // Get more grooves like a specific candidate (A/B/C)
            MORE_LIKE_GROOVE: {
              target: '#animalVoiceFlow.speaking.moreOptions',
              actions: ['setMoreLikeGroove', 'excludeCurrentCandidates'],
            },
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
            // BPM adjustment on existing query
            ADJUST_QUERY_BPM: [
              {
                guard: 'hasCurrentQuery',
                target: 'lookingUpGrooves',
                actions: ['adjustQueryBpm', 'excludeCurrentCandidates', 'resetMissedIntent'],
              },
              {
                actions: ['setNoQueryLine'],
              },
            ],
            SET_QUERY_BPM: [
              {
                guard: 'hasCurrentQuery',
                target: 'lookingUpGrooves',
                actions: ['setQueryBpm', 'excludeCurrentCandidates', 'resetMissedIntent'],
              },
              {
                actions: ['setNoQueryLine'],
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
            // Where are we - explain current state
            WHERE_ARE_WE: {
              actions: ['setWhereAreWeUnsureSelectionLine'],
            },
          },
          // Check on entry if we should enable fallback
          always: {
            guard: 'shouldEnableFallback',
            actions: ['enableFallback'],
          } as any,
        },

        // ----------------------------------------------------------------------
        // REPLAYING ONE - Replay a specific groove then go to feedback
        // ----------------------------------------------------------------------
        replayingOne: {
          description: 'Replaying a specific groove before feedback.',
          entry: ['logEntry', 'initReplayBars'],
          exit: ['logExit', 'setVirtualMidiStopped'],
          initial: 'selectingActor',
          states: {
            selectingActor: {
              always: [
                {
                  guard: 'isVirtualMidiEnabled',
                  target: 'virtualMidiPlayback',
                },
                {
                  target: 'simulatedPlayback',
                },
              ],
            },
            virtualMidiPlayback: {
              invoke: {
                src: virtualMidiJamActor,
                input: ({ context }: { context: AnimalContext }) => ({
                  bpm: context.sessionTempo || context.tempoBpm,
                  groove: context.selectedGroove || 'A',
                }),
              },
            },
            simulatedPlayback: {
              invoke: {
                src: barTimerActor,
              },
            },
          },
          on: {
            TICK_BAR: {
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
            REPLAY_COMPLETE: {
              target: '#animalVoiceFlow.speaking.feedback',
            },
            // Virtual MIDI error handling
            MIDI_ERROR: {
              target: '#animalVoiceFlow.error',
              actions: ['storeVirtualMidiError'],
            },
            // Where are we - explain current state
            WHERE_ARE_WE: {
              actions: ['setWhereAreWeReplayingLine'],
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
          entry: ['logEntry', 'setVirtualMidiPlaying'],
          exit: ['logExit', 'setVirtualMidiStopped'],
          initial: 'selectingActor',
          states: {
            selectingActor: {
              always: [
                {
                  guard: 'isVirtualMidiEnabled',
                  target: 'virtualMidiPlayback',
                },
                {
                  target: 'simulatedPlayback',
                },
              ],
            },
            virtualMidiPlayback: {
              invoke: {
                src: virtualMidiJamActor,
                input: ({ context }: { context: AnimalContext }) => ({
                  bpm: context.sessionTempo || context.tempoBpm,
                  groove: context.selectedGroove || 'A',
                }),
              },
            },
            simulatedPlayback: {
              invoke: {
                src: barTimerActor,
              },
            },
          },
          on: {
            TICK_BAR: {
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
            // Request current tempo - Animal says the tempo without changing state
            REQUEST_TEMPO: {
              actions: ['respondWithCurrentTempo'],
            },
            // Set specific tempo - "set tempo to 142"
            SET_TEMPO: {
              actions: ['setSpecificTempo'],
            },
            // Virtual MIDI error handling
            MIDI_ERROR: {
              target: '#animalVoiceFlow.error',
              actions: ['storeVirtualMidiError'],
            },
            // Where are we - explain current state
            WHERE_ARE_WE: {
              actions: ['setWhereAreWeJammingLine'],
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
            // Request current tempo - Animal says the tempo without changing state
            REQUEST_TEMPO: {
              actions: ['respondWithCurrentTempo'],
            },
            // Set specific tempo - "set tempo to 142"
            SET_TEMPO: {
              actions: ['setSpecificTempo'],
            },
            // Use preloaded results if available, otherwise do fresh search
            MORE_OPTIONS: [
              {
                guard: 'hasPreloadedMoreOptions',
                target: '#animalVoiceFlow.speaking.moreOptionsIntro',
                actions: ['usePreloadedMoreOptions'],
              },
              {
                target: '#animalVoiceFlow.speaking.moreOptions',
              },
            ],
            // Get more grooves like a specific candidate (A/B/C)
            MORE_LIKE_GROOVE: {
              target: '#animalVoiceFlow.speaking.moreOptions',
              actions: ['setMoreLikeGroove', 'excludeCurrentCandidates'],
            },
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
            // BPM adjustment on existing query
            ADJUST_QUERY_BPM: [
              {
                guard: 'hasCurrentQuery',
                target: 'lookingUpGrooves',
                actions: ['adjustQueryBpm', 'excludeCurrentCandidates', 'resetMissedIntent'],
              },
              {
                actions: ['setNoQueryLine'],
              },
            ],
            SET_QUERY_BPM: [
              {
                guard: 'hasCurrentQuery',
                target: 'lookingUpGrooves',
                actions: ['setQueryBpm', 'excludeCurrentCandidates', 'resetMissedIntent'],
              },
              {
                actions: ['setNoQueryLine'],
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
            // Where are we - explain current state
            WHERE_ARE_WE: {
              actions: ['setWhereAreWeFeedbackLine'],
            },
          },
        },
      },
    },

    // ========================================================================
    // PROJECT ACTIVE - Project/writing mode (stub for future)
    // ========================================================================
    projectActive: {
      description: 'Project/writing mode (stub for future)',
      initial: 'waitingForProject',
      on: {
        NEW_SESSION: {
          target: '#animalVoiceFlow.waitingForMode',
        },
        STOP: {
          target: '#animalVoiceFlow.idleArmed',
          actions: ['resetContext'],
        },
      },
      states: {
        waitingForProject: {
          description: 'Project mode - coming soon',
          entry: ['logEntry'],
          exit: ['logExit'],
          on: {
            BARGE_IN: {
              target: '#animalVoiceFlow.waitingForMode',
            },
            // Where are we - explain current state
            WHERE_ARE_WE: {
              actions: ['setWhereAreWeProjectLine'],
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
