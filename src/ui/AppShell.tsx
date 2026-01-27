/**
 * App Shell - Main application layout with dual-tab system
 *
 * This is a thin UI layer that:
 * - Manages machine instance and state
 * - Routes voice events to the machine
 * - Provides tab switching between Dev and Production views
 * - Contains no business logic
 */

import { useEffect, useState, useRef } from 'react';
import { useMachine } from '@xstate/react';
import { animalMachine } from '../machine/animalMachine';
import type { AnimalContext, GrooveId } from '../machine/types';
import { routeUtterance, getGrooveFromIntent, getGrooveFromReplayIntent, getGrooveFromMoreLikeIntent, progressiveMatch, generateClarifyingQuestion, getStateSuggestions, type RouteResult } from '../voice/intentRouter';
import { parseVoiceCommand, getMissingRequiredFields, applyDefaults } from '../database/grooveParser';
import { getStateString } from '../runtime/interpret';
import { speak } from '../adapters/ttsAdapter';

import { DevView } from './views/DevView';
import { ProductionView } from './views/ProductionView';
import { SettingsView } from './views/SettingsView';
import type { LogEntry, VoiceButton } from './panels';

// ============================================================================
// TYPES
// ============================================================================

type ViewMode = 'production' | 'dev' | 'settings';

// ============================================================================
// COMPONENT
// ============================================================================

export function AppShell() {
  const [state, send] = useMachine(animalMachine);
  const [voiceLog, setVoiceLog] = useState<LogEntry[]>([]);
  const [activeView, setActiveView] = useState<ViewMode>('production'); // Default to production
  const prevAnimalLine = useRef<string>('');

  // Get current state as string
  const currentState = getStateString(state.value);
  const context = state.context as AnimalContext;

  // State flags
  const isClarifying = currentState.includes('clarifying');
  const isUnsure = currentState.includes('unsureSelection');
  const isFeedback = currentState.includes('feedback');

  // ============================================================================
  // LOGGING
  // ============================================================================

  const addLog = (type: LogEntry['type'], message: string) => {
    setVoiceLog(prev => [...prev.slice(-99), { timestamp: new Date(), type, message }]);
  };

  // Log animal line changes and speak via TTS
  useEffect(() => {
    if (context.animalLine && context.animalLine !== prevAnimalLine.current) {
      addLog('animal', `Animal: "${context.animalLine}"`);
      speak(context.animalLine); // Speak via ElevenLabs TTS
      prevAnimalLine.current = context.animalLine;
    }
  }, [context.animalLine]);

  // Log state transitions
  useEffect(() => {
    addLog('system', `State → ${currentState}`);
  }, [currentState]);

  // ============================================================================
  // EVENT HANDLERS
  // ============================================================================

  const handleVoiceButton = (button: VoiceButton) => {
    // Special handling for direct control buttons
    if (button.utterance === '__BARGE_IN__') {
      addLog('event', 'BARGE_IN');
      send({ type: 'BARGE_IN' });
      return;
    }
    if (button.utterance === '__STOP__') {
      addLog('event', 'STOP');
      send({ type: 'STOP' });
      return;
    }

    // Log utterance
    addLog('utterance', `"${button.utterance}"`);

    // Store the utterance in context for chat history display
    send({ type: 'VOICE_UTTERANCE', text: button.utterance });

    // Route the utterance to determine intent
    const result: RouteResult = routeUtterance(button.utterance, state.value, context);

    // Log intent
    addLog('intent', `→ ${result.intent} (${result.confidence})`);

    // Check if blocked - still respond with suggestions!
    if (result.blocked) {
      addLog('blocked', result.blockedReason || 'Blocked in current state');
      // Don't silently fail - tell user what they can do
      const suggestions = getStateSuggestions(state.value);
      send({ type: 'UNCLEAR_UTTERANCE', suggestions });
      return;
    }

    // Send appropriate event based on intent
    switch (result.intent) {
      case 'wake':
        addLog('event', 'WAKE');
        send({ type: 'WAKE' });
        break;

      case 'new_session':
        addLog('event', 'NEW_SESSION');
        send({ type: 'NEW_SESSION' });
        break;

      case 'end_session':
        addLog('event', 'END_SESSION');
        send({ type: 'END_SESSION' });
        break;

      case 'stop':
        addLog('event', 'STOP');
        send({ type: 'STOP' });
        break;

      case 'barge_in':
        addLog('event', 'BARGE_IN');
        send({ type: 'BARGE_IN' });
        break;

      case 'where_are_we':
        addLog('event', 'WHERE_ARE_WE');
        send({ type: 'WHERE_ARE_WE' });
        break;

      case 'request_prompt':
        // Check if we're in clarifying state - send CLARIFY_ANSWER
        if (isClarifying) {
          addLog('event', `CLARIFY_ANSWER: "${button.utterance}"`);
          send({ type: 'CLARIFY_ANSWER', text: button.utterance });
        } else if (isUnsure || isFeedback) {
          // In unsureSelection or feedback, this is a modification request
          // Merge with existing request and send directly (existing BPM/powerHand carries over)
          const existingPrompt = context.requestPrompt || '';
          const mergedPrompt = `${existingPrompt} ${button.utterance}`.trim();
          addLog('event', `SUBMIT_REQUEST (modify): "${mergedPrompt}"`);
          send({ type: 'SUBMIT_REQUEST', prompt: mergedPrompt });
        } else {
          // Parse the request and check for missing required fields
          const filter = parseVoiceCommand(button.utterance);
          const missing = getMissingRequiredFields(filter);

          if (missing.length > 0) {
            addLog('event', `NEEDS_CLARIFICATION: missing ${missing.join(', ')}`);
            send({ type: 'NEEDS_CLARIFICATION', filter: applyDefaults(filter), missing });
          } else {
            addLog('event', `SUBMIT_REQUEST: "${button.utterance}"`);
            send({ type: 'SUBMIT_REQUEST', prompt: button.utterance });
          }
        }
        break;

      case 'select_a':
      case 'select_b':
      case 'select_c':
        const groove = getGrooveFromIntent(result.intent);
        if (groove) {
          addLog('event', `SELECT_GROOVE: ${groove}`);
          send({ type: 'SELECT_GROOVE', groove });
        }
        break;

      case 'tempo_up':
        addLog('event', 'TEMPO_UP');
        send({ type: 'TEMPO_UP' });
        break;

      case 'tempo_down':
        addLog('event', 'TEMPO_DOWN');
        send({ type: 'TEMPO_DOWN' });
        break;

      case 'request_tempo':
        addLog('event', 'REQUEST_TEMPO');
        send({ type: 'REQUEST_TEMPO' });
        break;

      case 'set_tempo':
        if (result.tempoValue) {
          addLog('event', `SET_TEMPO: ${result.tempoValue}`);
          send({ type: 'SET_TEMPO', bpm: result.tempoValue });
        }
        break;

      case 'bpm_up':
        addLog('event', 'BPM_UP');
        send({ type: 'BPM_UP' });
        break;

      case 'bpm_down':
        addLog('event', 'BPM_DOWN');
        send({ type: 'BPM_DOWN' });
        break;

      case 'more_options':
        addLog('event', 'MORE_OPTIONS');
        send({ type: 'MORE_OPTIONS' });
        break;

      case 'more_like_a':
      case 'more_like_b':
      case 'more_like_c':
        const moreLikeGroove = getGrooveFromMoreLikeIntent(result.intent);
        if (moreLikeGroove) {
          addLog('event', `MORE_LIKE_GROOVE: ${moreLikeGroove}`);
          send({ type: 'MORE_LIKE_GROOVE', groove: moreLikeGroove });
        }
        break;

      case 'replay_all':
        addLog('event', 'REPLAY_ALL');
        send({ type: 'REPLAY_ALL' });
        break;

      case 'replay_a':
      case 'replay_b':
      case 'replay_c':
        const replayGroove = getGrooveFromReplayIntent(result.intent);
        if (replayGroove) {
          addLog('event', `REPLAY_ONE: ${replayGroove}`);
          send({ type: 'REPLAY_ONE', groove: replayGroove });
        }
        break;

      case 'unclear':
        addLog('event', 'UNCLEAR_UTTERANCE');
        send({ type: 'UNCLEAR_UTTERANCE' });
        break;

      case 'select_jam_mode':
        addLog('event', 'SELECT_JAM_MODE');
        send({ type: 'SELECT_JAM_MODE' });
        break;

      case 'select_write_mode':
        addLog('event', 'SELECT_WRITE_MODE');
        send({ type: 'SELECT_WRITE_MODE' });
        break;

      case 'adjust_query_bpm':
        if (result.bpmAdjustment) {
          addLog('event', `ADJUST_QUERY_BPM: delta=${result.bpmAdjustment.value}`);
          send({ type: 'ADJUST_QUERY_BPM', delta: result.bpmAdjustment.value });
        }
        break;

      case 'set_query_bpm':
        if (result.bpmAdjustment) {
          addLog('event', `SET_QUERY_BPM: bpm=${result.bpmAdjustment.value}`);
          send({ type: 'SET_QUERY_BPM', bpm: result.bpmAdjustment.value });
        }
        break;

      case 'unknown':
      default:
        // If we're in clarifying state, treat unknown as a clarify answer
        if (isClarifying) {
          addLog('event', `CLARIFY_ANSWER: "${button.utterance}"`);
          send({ type: 'CLARIFY_ANSWER', text: button.utterance });
        } else {
          // PROGRESSIVE MATCHING - always ensure Animal responds
          // Pass 1: Try progressive keyword matching
          const progressive = progressiveMatch(result.originalText, state.value, state.context);

          if (progressive.confidence >= 0.5 && progressive.intent !== 'unknown') {
            // Good confidence - dispatch the inferred intent directly
            addLog('intent', `→ ${progressive.intent} (${progressive.method}, ${Math.round(progressive.confidence * 100)}%)`);

            // Dispatch the matched intent
            switch (progressive.intent) {
              case 'select_jam_mode':
                send({ type: 'SELECT_JAM_MODE' });
                break;
              case 'select_write_mode':
                send({ type: 'SELECT_WRITE_MODE' });
                break;
              case 'select_a':
                send({ type: 'SELECT_GROOVE', groove: 'A' });
                break;
              case 'select_b':
                send({ type: 'SELECT_GROOVE', groove: 'B' });
                break;
              case 'select_c':
                send({ type: 'SELECT_GROOVE', groove: 'C' });
                break;
              case 'more_options':
                send({ type: 'MORE_OPTIONS' });
                break;
              case 'replay_all':
                send({ type: 'REPLAY_ALL' });
                break;
              case 'tempo_up':
                send({ type: 'TEMPO_UP' });
                break;
              case 'tempo_down':
                send({ type: 'TEMPO_DOWN' });
                break;
              case 'bpm_up':
                send({ type: 'BPM_UP' });
                break;
              case 'bpm_down':
                send({ type: 'BPM_DOWN' });
                break;
              case 'barge_in':
                send({ type: 'BARGE_IN' });
                break;
              case 'stop':
                send({ type: 'STOP' });
                break;
              case 'new_session':
                send({ type: 'NEW_SESSION' });
                break;
              default:
                // Fallback - ask for clarification
                const clarify = generateClarifyingQuestion(result.originalText, state.value);
                send({ type: 'UNCLEAR_UTTERANCE', suggestions: [clarify.question] });
            }
          } else if (progressive.confidence >= 0.3) {
            // Low confidence - ask clarifying question using their words
            const clarify = generateClarifyingQuestion(result.originalText, state.value);
            addLog('system', `Low confidence (${Math.round(progressive.confidence * 100)}%) - asking clarification`);
            send({ type: 'UNCLEAR_UTTERANCE', suggestions: [clarify.question] });
          } else {
            // No match at all - give suggestions for current state
            const suggestions = getStateSuggestions(state.value);
            addLog('system', 'No match - suggesting commands');
            send({ type: 'UNCLEAR_UTTERANCE', suggestions });
          }
        }
        break;
    }
  };

  const handleFallbackSelect = (groove: GrooveId) => {
    addLog('event', `FALLBACK_SELECT: ${groove}`);
    send({ type: 'FALLBACK_SELECT', groove });
  };

  // Handle speech-to-text result
  const handleSpeechResult = (transcript: string) => {
    // Create a voice button from the transcript and route it
    const button: VoiceButton = {
      label: `"${transcript}"`,
      utterance: transcript,
      category: 'request', // Will be re-categorized by intent router
    };
    handleVoiceButton(button);
  };

  // Handle interim speech (for logging)
  const handleInterimSpeech = (transcript: string) => {
    addLog('system', `[STT] "${transcript}"`);
  };

  // Handle listening state change
  const handleListeningChange = (listening: boolean) => {
    addLog('system', listening ? '[STT] Listening started' : '[STT] Listening stopped');
  };

  // Handle text submission from production view
  const handleSubmitMessage = (text: string) => {
    const button: VoiceButton = {
      label: text,
      utterance: text,
      category: 'request',
    };
    handleVoiceButton(button);
  };

  // ============================================================================
  // RENDER
  // ============================================================================

  return (
    <div className="app">
      <header className="app-header">
        <h1>AnimalAI</h1>
        <p className="subtitle">Voice-Flow State Machine • XState + React</p>

        {/* Tab Switcher */}
        <div className="view-tabs">
          <button
            className={`tab-button ${activeView === 'production' ? 'active' : ''}`}
            onClick={() => setActiveView('production')}
          >
            Production
          </button>
          <button
            className={`tab-button ${activeView === 'dev' ? 'active' : ''}`}
            onClick={() => setActiveView('dev')}
          >
            Dev
          </button>
          <button
            className={`tab-button ${activeView === 'settings' ? 'active' : ''}`}
            onClick={() => setActiveView('settings')}
          >
            Settings
          </button>
        </div>
      </header>

      {/* Conditionally render views based on active tab */}
      {activeView === 'production' && (
        <ProductionView
          stateValue={state.value}
          context={context}
          onSubmitMessage={handleSubmitMessage}
        />
      )}
      {activeView === 'dev' && (
        <DevView
          stateValue={state.value}
          context={context}
          voiceLog={voiceLog}
          onVoiceButton={handleVoiceButton}
          onFallbackSelect={handleFallbackSelect}
          onSpeechResult={handleSpeechResult}
          onInterimSpeech={handleInterimSpeech}
          onListeningChange={handleListeningChange}
        />
      )}
      {activeView === 'settings' && (
        <SettingsView />
      )}
    </div>
  );
}
