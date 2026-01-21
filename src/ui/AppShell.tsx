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
import { routeUtterance, getGrooveFromIntent, type RouteResult } from '../voice/intentRouter';
import { getStateString } from '../runtime/interpret';
import { speak } from '../adapters/ttsAdapter';

import {
  StatePanel,
  ContextPanel,
  LogsPanel,
  PlaybackPanel,
  CandidatesPanel,
  VoiceConsole,
  AnimalSaysPanel,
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
        addLog('event', `SUBMIT_REQUEST: "${button.utterance}"`);
        send({ type: 'SUBMIT_REQUEST', prompt: button.utterance });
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
        
      case 'unclear':
        addLog('event', 'UNCLEAR_UTTERANCE');
        send({ type: 'UNCLEAR_UTTERANCE' });
        break;
        
      case 'unknown':
        addLog('system', 'Unknown utterance - no action');
        break;
    }
  };
  
  const handleFallbackSelect = (groove: GrooveId) => {
    addLog('event', `FALLBACK_SELECT: ${groove}`);
    send({ type: 'FALLBACK_SELECT', groove });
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
      
      <div className="main-grid">
        {/* LEFT COLUMN - Voice Console */}
        <div className="left-column">
          <VoiceConsole
            onVoiceButton={handleVoiceButton}
            onFallbackSelect={handleFallbackSelect}
            showFallback={showFallback}
          />
        </div>
        
        {/* MIDDLE COLUMN - Status & Playback */}
        <div className="middle-column">
          <AnimalSaysPanel line={context.animalLine} />
          <StatePanel stateValue={state.value} context={context} />
          <PlaybackPanel 
            context={context} 
            isAuditioning={isAuditioning} 
            isJamming={isJamming} 
          />
          {context.candidates && (
            <CandidatesPanel
              candidates={context.candidates}
              auditionIndex={context.auditionIndex}
              selectedGroove={context.selectedGroove}
              isAuditioning={isAuditioning}
            />
          )}
        </div>
        
        {/* RIGHT COLUMN - Logs & Context */}
        <div className="right-column">
          <LogsPanel logs={voiceLog} />
          <ContextPanel context={context} />
        </div>
      </div>
    </div>
  );
}
