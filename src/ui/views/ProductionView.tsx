/**
 * Production View - Cosmic Recording Studio Interface
 *
 * Layout:
 * - Left (22%): Command channel with mic button + message history
 * - Center (56%): Animated talking nebula (main focus)
 * - Right (22%): Animal's response feed
 *
 * Design: Dark soundproofed studio meets cosmic wonder
 */

import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import type { StateValue } from 'xstate';
import type { AnimalContext } from '../../machine/types';
import { isSpeaking } from '../../util/speakingState';
import { TalkingNebula } from '../effects/TalkingNebula';
import { ChatLogPanel } from '../panels/ChatLogPanel';
import { AnimalFeedPanel } from '../panels/AnimalFeedPanel';
import {
  startListening,
  stopListening,
  isSTTSupported,
  prewarmSTT,
  type STTResult,
} from '../../adapters/sttAdapter';

/**
 * Extract the primary machine state name from XState's StateValue
 * Handles both string values and nested objects like { sessionActive: 'jamming' }
 */
function getMachineStateName(stateValue: StateValue): string {
  if (typeof stateValue === 'string') {
    return stateValue;
  }
  // For compound states, find the deepest non-speaking state
  // (speaking is a parallel region, we want the main state)
  const keys = Object.keys(stateValue);
  for (const key of keys) {
    if (key === 'speaking') continue; // Skip parallel speaking region
    const nested = (stateValue as Record<string, StateValue>)[key];
    if (typeof nested === 'string') {
      return nested;
    }
    if (typeof nested === 'object') {
      return getMachineStateName(nested);
    }
  }
  return keys[0] || 'idleArmed';
}

interface ProductionViewProps {
  stateValue: StateValue;
  context: AnimalContext;
  onSubmitMessage: (text: string) => void;
}

export function ProductionView({ stateValue, context, onSubmitMessage }: ProductionViewProps) {
  const speaking = isSpeaking(stateValue);
  const machineState = useMemo(() => getMachineStateName(stateValue), [stateValue]);

  // Voice input state
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  // Cache STT support check - only run once
  const supported = useMemo(() => isSTTSupported(), []);

  // Refs for tracking transcripts and callbacks
  const finalTranscriptRef = useRef('');
  const lastInterimRef = useRef('');
  const isListeningRef = useRef(false);
  const startRecordingRef = useRef<() => void>(() => {});
  const stopRecordingRef = useRef<() => void>(() => {});
  const pendingSubmitRef = useRef(false); // Flag to submit when FINAL arrives

  useEffect(() => {
    isListeningRef.current = isListening;
  }, [isListening]);

  // Pre-warm STT on mount for faster first response
  useEffect(() => {
    if (supported) {
      prewarmSTT();
    }
  }, [supported]);

  // Throttle interim updates for performance
  const lastUpdateRef = useRef(0);
  const pendingTextRef = useRef('');
  const updateTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Handle speech results with throttling for interim updates
  const handleResult = useCallback((result: STTResult) => {
    if (result.isFinal) {
      // Final results update immediately
      finalTranscriptRef.current += (finalTranscriptRef.current ? ' ' : '') + result.transcript;
      lastInterimRef.current = '';
      pendingTextRef.current = finalTranscriptRef.current;
      setInterimText(finalTranscriptRef.current);

      // If we're waiting to submit (user released spacebar), do it now
      if (pendingSubmitRef.current) {
        pendingSubmitRef.current = false;
        const transcript = finalTranscriptRef.current.trim();
        if (transcript) {
          onSubmitMessage(transcript);
        }
        // Reset state regardless of whether we had a transcript
        setInterimText('');
        finalTranscriptRef.current = '';
        lastInterimRef.current = '';
        pendingTextRef.current = '';
      }
    } else {
      // Throttle interim updates to every 50ms for smoother display
      const combined = finalTranscriptRef.current
        ? `${finalTranscriptRef.current} ${result.transcript}`
        : result.transcript;
      lastInterimRef.current = combined;
      pendingTextRef.current = combined;

      const now = Date.now();
      if (now - lastUpdateRef.current > 50) {
        lastUpdateRef.current = now;
        setInterimText(combined);
      } else if (!updateTimeoutRef.current) {
        updateTimeoutRef.current = setTimeout(() => {
          setInterimText(pendingTextRef.current);
          lastUpdateRef.current = Date.now();
          updateTimeoutRef.current = null;
        }, 50);
      }
    }
  }, [onSubmitMessage]);

  // Start listening
  const startRecording = useCallback(() => {
    if (!supported || isListeningRef.current) return;

    // Reset all state
    finalTranscriptRef.current = '';
    lastInterimRef.current = '';
    pendingTextRef.current = '';
    pendingSubmitRef.current = false;
    setInterimText('');

    startListening({
      onResult: handleResult,
      onStart: () => setIsListening(true),
      onEnd: () => setIsListening(false),
      onError: () => setIsListening(false),
    });
  }, [supported, handleResult]);

  // Stop listening and submit
  const stopRecording = useCallback(() => {
    // Mark that we want to submit when FINAL arrives
    pendingSubmitRef.current = true;

    // Tell STT to stop (will trigger transcription and FINAL event)
    stopListening();

    setIsListening(false);
  }, []);

  // Keep refs in sync with callbacks
  useEffect(() => {
    startRecordingRef.current = startRecording;
    stopRecordingRef.current = stopRecording;
  }, [startRecording, stopRecording]);

  // Spacebar hotkey - use refs to avoid re-registering listeners
  useEffect(() => {
    if (!supported) return;

    let isSpaceDown = false; // Track space state to prevent double-fires

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.repeat || isSpaceDown) return;

      isSpaceDown = true;
      e.preventDefault();
      startRecordingRef.current();
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (!isSpaceDown) return;

      isSpaceDown = false;
      e.preventDefault();
      stopRecordingRef.current();
    };

    // Also handle blur to reset space state
    const handleBlur = () => {
      if (isSpaceDown) {
        isSpaceDown = false;
        stopRecordingRef.current();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [supported]); // Only depend on supported - callbacks accessed via refs

  // State-to-CSS-color mapping
  const stateColors: Record<string, { color: string; glow: string }> = {
    idleArmed: { color: '#64748b', glow: 'rgba(100, 116, 139, 0.15)' },
    idleListening: { color: '#06b6d4', glow: 'rgba(6, 182, 212, 0.15)' },
    speaking: { color: '#f59e0b', glow: 'rgba(245, 158, 11, 0.15)' },
    waitingForRequest: { color: '#94a3b8', glow: 'rgba(148, 163, 184, 0.15)' },
    clarifying: { color: '#fb923c', glow: 'rgba(251, 146, 60, 0.15)' },
    lookingUpGrooves: { color: '#3b82f6', glow: 'rgba(59, 130, 246, 0.2)' },
    announceAudition: { color: '#8b5cf6', glow: 'rgba(139, 92, 246, 0.15)' },
    auditioning: { color: '#8b5cf6', glow: 'rgba(139, 92, 246, 0.2)' },
    unsureSelection: { color: '#7c3aed', glow: 'rgba(124, 58, 237, 0.15)' },
    replayingOne: { color: '#10b981', glow: 'rgba(16, 185, 129, 0.2)' },
    jamming: { color: '#10b981', glow: 'rgba(16, 185, 129, 0.25)' },
    feedback: { color: '#14b8a6', glow: 'rgba(20, 184, 166, 0.15)' },
    error: { color: '#f97316', glow: 'rgba(249, 115, 22, 0.2)' },
  };

  const { color: stateColor, glow: stateGlow } = stateColors[machineState] || stateColors.idleArmed;

  // CSS custom properties for state-aware styling
  const stateStyle = {
    '--current-state-color': stateColor,
    '--current-state-glow': stateGlow,
  } as React.CSSProperties;

  return (
    <div className="production-view" data-state={machineState} style={stateStyle}>
      <div className="production-grid">
        {/* LEFT PANEL - Command Channel */}
        <aside className="production-left">
          {/* Voice Input Section */}
          <div className="voice-input-section">
            <button
              className={`studio-mic-btn ${isListening ? 'on-air' : ''}`}
              onMouseDown={startRecording}
              onMouseUp={stopRecording}
              onMouseLeave={isListening ? stopRecording : undefined}
              onTouchStart={startRecording}
              onTouchEnd={stopRecording}
              disabled={!supported}
            >
              <div className="mic-indicator">
                <div className="mic-ring" />
                <div className="mic-core">
                  <svg viewBox="0 0 24 24" fill="currentColor" width="24" height="24">
                    <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z" />
                    <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" />
                  </svg>
                </div>
              </div>
              <div className="mic-status">
                <span className="status-text">{isListening ? 'Recording' : 'Hold to Speak'}</span>
                <span className="hotkey-hint">
                  <kbd>Space</kbd>
                </span>
              </div>
            </button>

            {/* Live Transcript */}
            {interimText && (
              <div className="live-transcript">
                <span className="transcript-wave">◉</span>
                <span className="transcript-content">{interimText}</span>
              </div>
            )}
          </div>

          {/* Chat History */}
          <ChatLogPanel
            userChatHistory={context.userChatHistory}
            onSubmitMessage={onSubmitMessage}
          />
        </aside>

        {/* CENTER - Animated Nebula */}
        <main className="production-center">
          <TalkingNebula
            isSpeaking={speaking}
            machineState={machineState}
            tempoBpm={context.sessionTempo || context.tempoBpm}
          />

          {/* Subtle state indicator */}
          <div className="center-overlay">
            {speaking && <div className="speaking-indicator">◉ Speaking</div>}
          </div>
        </main>

        {/* RIGHT PANEL - Animal Response Feed */}
        <aside className="production-right">
          <AnimalFeedPanel
            animalChatHistory={context.animalChatHistory}
            machineState={machineState}
            isSpeaking={speaking}
          />
        </aside>
      </div>
    </div>
  );
}
