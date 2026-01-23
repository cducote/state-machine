/**
 * Dev View - Development/Debug Interface
 *
 * Multi-panel layout showing state machine internals:
 * - Left: Input controls (MicButton, VoiceConsole)
 * - Center: Status widgets, playback, candidates
 * - Right: Voice log
 */

import type { StateValue } from 'xstate';
import type { AnimalContext, GrooveId } from '../../machine/types';
import { getStateString } from '../../runtime/interpret';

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
  onVoiceButton,
  onFallbackSelect,
  onSpeechResult,
  onInterimSpeech,
  onListeningChange,
}: DevViewProps) {
  const currentState = getStateString(stateValue);

  // State flags
  const isAuditioning = currentState.includes('auditioning');
  const isJamming = currentState.includes('jamming');
  const isUnsure = currentState.includes('unsureSelection');
  const showFallback = context.uiFallbackEnabled && isUnsure;

  return (
    <div className="dev-view">
      <div className="main-grid three-column">
        {/* LEFT COLUMN - Input Controls */}
        <aside className="input-column">
          <div className="column-header">Input</div>
          <MicButton
            onSpeechResult={onSpeechResult}
            onInterimResult={onInterimSpeech}
            onListeningChange={onListeningChange}
          />
          <VoiceConsole
            onVoiceButton={onVoiceButton}
            onFallbackSelect={onFallbackSelect}
            showFallback={showFallback}
          />
        </aside>

        {/* CENTER COLUMN - Status & Widgets */}
        <main className="center-column">
          <AnimalSaysPanel line={context.animalLine} />
          <div className="widget-grid">
            <StatePanel stateValue={stateValue} context={context} />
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
