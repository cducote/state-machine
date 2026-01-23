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

import { useState, useCallback, useRef, useEffect } from 'react';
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
  type STTResult,
} from '../../adapters/sttAdapter';

interface ProductionViewProps {
  stateValue: StateValue;
  context: AnimalContext;
  onSubmitMessage: (text: string) => void;
}

export function ProductionView({ stateValue, context, onSubmitMessage }: ProductionViewProps) {
  const speaking = isSpeaking(stateValue);

  // Voice input state
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const supported = isSTTSupported();

  // Refs for tracking transcripts
  const finalTranscriptRef = useRef('');
  const lastInterimRef = useRef('');
  const isListeningRef = useRef(false);

  useEffect(() => {
    isListeningRef.current = isListening;
  }, [isListening]);

  // Handle speech results
  const handleResult = useCallback((result: STTResult) => {
    if (result.isFinal) {
      finalTranscriptRef.current += (finalTranscriptRef.current ? ' ' : '') + result.transcript;
      lastInterimRef.current = '';
      setInterimText(finalTranscriptRef.current);
    } else {
      const combined = finalTranscriptRef.current
        ? `${finalTranscriptRef.current} ${result.transcript}`
        : result.transcript;
      lastInterimRef.current = combined;
      setInterimText(combined);
    }
  }, []);

  // Start listening
  const startRecording = useCallback(() => {
    if (!supported || isListeningRef.current) return;

    finalTranscriptRef.current = '';
    lastInterimRef.current = '';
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
    if (!isListeningRef.current) return;

    stopListening();

    let transcript = finalTranscriptRef.current.trim();
    if (!transcript && lastInterimRef.current) {
      transcript = lastInterimRef.current.trim();
    }

    if (transcript) {
      onSubmitMessage(transcript);
    }

    setInterimText('');
    finalTranscriptRef.current = '';
    lastInterimRef.current = '';
  }, [onSubmitMessage]);

  // Spacebar hotkey
  useEffect(() => {
    if (!supported) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.repeat) return;

      e.preventDefault();
      startRecording();
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      e.preventDefault();
      stopRecording();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [supported, startRecording, stopRecording]);

  return (
    <div className="production-view">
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
          <TalkingNebula isSpeaking={speaking} />

          {/* Subtle state indicator */}
          <div className="center-overlay">
            {speaking && <div className="speaking-indicator">◉ Speaking</div>}
          </div>
        </main>

        {/* RIGHT PANEL - Animal Response Feed */}
        <aside className="production-right">
          <AnimalFeedPanel animalChatHistory={context.animalChatHistory} />
        </aside>
      </div>
    </div>
  );
}
