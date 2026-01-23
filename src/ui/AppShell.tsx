/**
 * App Shell - Main application layout
 * 
 * This is a thin UI layer that:
 * - Renders state/context from the machine
 * - Sends events via the voice router
 * - Contains no business logic
 */

import { useEffect, useState, useRef } from 'react';
import { useMachine } from '@xstate/react';
import { animalMachine } from '../machine/animalMachine';
import type { AnimalContext, GrooveId } from '../machine/types';
import { routeUtterance, getGrooveFromIntent, getGrooveFromReplayIntent, type RouteResult } from '../voice/intentRouter';
import { parseVoiceCommand, getMissingRequiredFields, applyDefaults } from '../database/grooveParser';
import { getStateString } from '../runtime/interpret';
import { speak } from '../adapters/ttsAdapter';

import {
  StatePanel,
  LogsPanel,
  PlaybackPanel,
  CandidatesPanel,
  VoiceConsole,
  AnimalSaysPanel,
  SearchLogPanel,
  MicButton,
  type LogEntry,
  type VoiceButton,
} from './panels';

// ============================================================================
// COMPONENT
// ============================================================================

export function AppShell() {
  const [state, send] = useMachine(animalMachine);
  const [voiceLog, setVoiceLog] = useState<LogEntry[]>([]);
  const prevAnimalLine = useRef<string>('');
  
  // Get current state as string
  const currentState = getStateString(state.value);
  const context = state.context as AnimalContext;
  
  // State flags
  const isAuditioning = currentState.includes('auditioning');
  const isJamming = currentState.includes('jamming');
  const isUnsure = currentState.includes('unsureSelection');
  const isClarifying = currentState.includes('clarifying');
  const isFeedback = currentState.includes('feedback');
  const showFallback = context.uiFallbackEnabled && isUnsure;
  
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
    
    // Route the utterance
    const result: RouteResult = routeUtterance(button.utterance, state.value, context);
    
    // Log intent
    addLog('intent', `→ ${result.intent} (${result.confidence})`);
    
    // Check if blocked
    if (result.blocked) {
      addLog('blocked', result.blockedReason || 'Blocked in current state');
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

      case 'unknown':
        // If we're in clarifying state, treat unknown as a clarify answer
        if (isClarifying) {
          addLog('event', `CLARIFY_ANSWER: "${button.utterance}"`);
          send({ type: 'CLARIFY_ANSWER', text: button.utterance });
        } else {
          addLog('system', 'Unknown utterance - no action');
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

  // ============================================================================
  // RENDER
  // ============================================================================
  
  return (
    <div className="app">
      <header className="app-header">
        <h1>AnimalAI</h1>
        <p className="subtitle">Voice-Flow State Machine • XState + React</p>
      </header>

      <div className="main-grid three-column">
        {/* LEFT COLUMN - Input Controls */}
        <aside className="input-column">
          <div className="column-header">Input</div>
          <MicButton
            onSpeechResult={handleSpeechResult}
            onInterimResult={handleInterimSpeech}
            onListeningChange={handleListeningChange}
          />
          <VoiceConsole
            onVoiceButton={handleVoiceButton}
            onFallbackSelect={handleFallbackSelect}
            showFallback={showFallback}
          />
        </aside>

        {/* CENTER COLUMN - Status & Widgets */}
        <main className="center-column">
          <AnimalSaysPanel line={context.animalLine} />
          <div className="widget-grid">
            <StatePanel stateValue={state.value} context={context} />
            <PlaybackPanel
              context={context}
              isAuditioning={isAuditioning}
              isJamming={isJamming}
            />
          </div>
          <SearchLogPanel searchLog={context.searchLog} />
          {context.candidates && (
            <CandidatesPanel
              candidates={context.candidates}
              auditionIndex={context.auditionIndex}
              selectedGroove={context.selectedGroove}
              isAuditioning={isAuditioning}
            />
          )}
        </main>

        {/* RIGHT COLUMN - Voice Log */}
        <aside className="log-column">
          <div className="column-header">Voice Log</div>
          <LogsPanel logs={voiceLog} />
        </aside>
      </div>
    </div>
  );
}
