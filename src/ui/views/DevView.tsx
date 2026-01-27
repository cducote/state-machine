/**
 * Dev View - Console-Centric Development Interface
 *
 * Primary focus: DevConsole for live data inspection
 * - Left: Minimal input (mic + text)
 * - Center: DevConsole (tabs: Query, Grooves, Candidates, Context)
 * - Right: Status (Animal says + Voice log)
 */

import { useState, FormEvent } from 'react';
import type { StateValue } from 'xstate';
import type { AnimalContext, GrooveId } from '../../machine/types';
import { getStateString } from '../../runtime/interpret';

import {
  LogsPanel,
  MicButton,
  DevConsole,
  type LogEntry,
  type VoiceButton,
} from '../panels';

interface DevViewProps {
  stateValue: StateValue;
  context: AnimalContext;
  voiceLog: LogEntry[];
  onVoiceButton: (button: VoiceButton) => void;
  onFallbackSelect: (groove: GrooveId) => void;
  onSpeechResult: (transcript: string) => void;
  onInterimSpeech: (transcript: string) => void;
  onListeningChange: (listening: boolean) => void;
}

export function DevView({
  stateValue,
  context,
  voiceLog,
  // onVoiceButton - keeping in props for API compatibility but not using
  onSpeechResult,
  onInterimSpeech,
  onListeningChange,
}: DevViewProps) {
  const currentState = getStateString(stateValue);
  const [textInput, setTextInput] = useState('');

  const handleTextSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (textInput.trim()) {
      onSpeechResult(textInput.trim());
      setTextInput('');
    }
  };

  // Quick action buttons for common dev commands
  const quickActions = [
    { label: 'Wake', command: 'animal' },
    { label: 'New Session', command: 'start a new session' },
    { label: 'Stop', command: 'stop' },
    { label: 'Pause', command: 'pause' },
  ];

  return (
    <div className="dev-view">
      <div className="dev-layout">
        {/* LEFT - Input Controls */}
        <aside className="dev-left">
          {/* Mic Button */}
          <div className="dev-input-section">
            <div className="dev-input-header">Voice Input</div>
            <div className="dev-input-content">
              <MicButton
                onSpeechResult={onSpeechResult}
                onInterimResult={onInterimSpeech}
                onListeningChange={onListeningChange}
              />
            </div>
          </div>

          {/* Text Input */}
          <div className="dev-input-section">
            <div className="dev-input-header">Text Input</div>
            <div className="dev-input-content">
              <form onSubmit={handleTextSubmit}>
                <textarea
                  className="dev-text-input"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="Type a voice command..."
                  rows={3}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleTextSubmit(e);
                    }
                  }}
                />
              </form>
              <div className="quick-actions">
                {quickActions.map((action) => (
                  <button
                    key={action.command}
                    className="quick-action-btn"
                    onClick={() => onSpeechResult(action.command)}
                  >
                    {action.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Groove Request Shortcuts */}
          <div className="dev-input-section">
            <div className="dev-input-header">Groove Requests</div>
            <div className="dev-input-content">
              <div className="groove-shortcuts">
                <button
                  className="groove-shortcut-btn"
                  onClick={() => onSpeechResult('play a rock beat at 120 BPM hi-hat')}
                >
                  Rock 120 Hi-Hat
                </button>
                <button
                  className="groove-shortcut-btn"
                  onClick={() => onSpeechResult('give me a funky groove at 100 BPM ride')}
                >
                  Funk 100 Ride
                </button>
                <button
                  className="groove-shortcut-btn"
                  onClick={() => onSpeechResult('jazz swing at 140 BPM')}
                >
                  Jazz 140
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* CENTER - DevConsole */}
        <main className="dev-center">
          <DevConsole
            context={context}
            currentState={currentState}
          />
        </main>

        {/* RIGHT - Status */}
        <aside className="dev-right">
          {/* Animal Says */}
          <div className="dev-status-panel">
            <div className="dev-status-header">Animal Says</div>
            <div className="dev-status-content">
              <div className={`animal-line ${!context.animalLine ? 'empty' : ''}`}>
                {context.animalLine || '(waiting...)'}
              </div>
            </div>
          </div>

          {/* Voice Log */}
          <div className="dev-status-panel voice-log-compact">
            <div className="dev-status-header">Voice Log</div>
            <LogsPanel logs={voiceLog} />
          </div>
        </aside>
      </div>
    </div>
  );
}
