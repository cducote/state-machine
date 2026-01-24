/**
 * MicButton - Push-to-talk microphone button with spacebar hotkey
 *
 * Hold spacebar or click to start listening.
 * Release to stop and submit the recognized speech.
 */

import { useState, useEffect, useCallback, useRef, useLayoutEffect } from 'react';
import {
  startListening,
  stopListening,
  isSTTSupported,
  getBrowserSupport,
  type STTResult,
} from '../../adapters/sttAdapter';

// ============================================================================
// TYPES
// ============================================================================

interface MicButtonProps {
  onSpeechResult: (transcript: string) => void;
  onInterimResult?: (transcript: string) => void;
  onListeningChange?: (isListening: boolean) => void;
  disabled?: boolean;
}

// ============================================================================
// COMPONENT
// ============================================================================

export function MicButton({
  onSpeechResult,
  onInterimResult,
  onListeningChange,
  disabled = false,
}: MicButtonProps) {
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [supported] = useState(() => isSTTSupported());

  // Track transcripts during session
  const finalTranscriptRef = useRef('');
  const lastInterimRef = useRef(''); // Track last interim for fallback
  const isListeningRef = useRef(false);
  const listenStartTimeRef = useRef<number>(0); // Track when listening started
  const LOGGING_DELAY_MS = 1500; // Delay before logging interim results

  // Keep ref in sync with state
  useEffect(() => {
    isListeningRef.current = isListening;
  }, [isListening]);

  // Prevent spacebar scroll globally (runs before React events)
  useLayoutEffect(() => {
    const preventSpaceScroll = (e: KeyboardEvent) => {
      if (e.code === 'Space' &&
          !(e.target instanceof HTMLInputElement) &&
          !(e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
      }
    };
    document.addEventListener('keydown', preventSpaceScroll, { capture: true });
    return () => document.removeEventListener('keydown', preventSpaceScroll, { capture: true });
  }, []);

  // Handle speech results
  const handleResult = useCallback((result: STTResult) => {
    // Check if enough time has passed to start logging
    const elapsed = Date.now() - listenStartTimeRef.current;
    const shouldLog = elapsed >= LOGGING_DELAY_MS;

    if (result.isFinal) {
      // Accumulate final transcripts
      finalTranscriptRef.current += (finalTranscriptRef.current ? ' ' : '') + result.transcript;
      lastInterimRef.current = ''; // Clear interim since we have final
      setInterimText(finalTranscriptRef.current);
      if (shouldLog) {
        onInterimResult?.(finalTranscriptRef.current);
      }
    } else {
      // Show interim result combined with any accumulated final
      const combined = finalTranscriptRef.current
        ? `${finalTranscriptRef.current} ${result.transcript}`
        : result.transcript;
      // Store the FULL combined text as fallback (not just the latest chunk)
      lastInterimRef.current = combined;
      setInterimText(combined);
      if (shouldLog) {
        onInterimResult?.(combined);
      }
    }
  }, [onInterimResult]);

  // Start listening
  const startRecording = useCallback(() => {
    if (disabled || !supported || isListeningRef.current) return;

    setError(null);
    finalTranscriptRef.current = '';
    lastInterimRef.current = '';
    listenStartTimeRef.current = Date.now(); // Track start time for logging delay
    setInterimText('');

    const success = startListening({
      onResult: handleResult,
      onStart: () => {
        setIsListening(true);
        onListeningChange?.(true);
      },
      onEnd: () => {
        setIsListening(false);
        onListeningChange?.(false);
      },
      onError: (err) => {
        setError(err);
        setIsListening(false);
        onListeningChange?.(false);
      },
    });

    if (!success) {
      setError('Failed to start speech recognition');
    }
  }, [disabled, supported, handleResult, onListeningChange]);

  // Stop listening and submit result
  const stopRecording = useCallback(() => {
    if (!isListeningRef.current) return;

    stopListening();

    // Use final transcript, or fall back to last interim if no final was received
    // (Web Speech API often doesn't mark short utterances as final)
    let transcript = finalTranscriptRef.current.trim();
    if (!transcript && lastInterimRef.current) {
      transcript = lastInterimRef.current.trim();
    }

    if (transcript) {
      onSpeechResult(transcript);
    }

    setInterimText('');
    finalTranscriptRef.current = '';
    lastInterimRef.current = '';
  }, [onSpeechResult]);

  // Spacebar hotkey: hold to talk
  useEffect(() => {
    if (disabled || !supported) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Only trigger on spacebar, and not when typing in an input
      if (e.code !== 'Space') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.repeat) return; // Ignore key repeat

      e.preventDefault();
      startRecording();
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      e.preventDefault();
      stopRecording();
    };

    // Use capture phase to intercept spacebar BEFORE default scroll behavior
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    window.addEventListener('keyup', handleKeyUp, { capture: true });

    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      window.removeEventListener('keyup', handleKeyUp, { capture: true });
    };
  }, [disabled, supported, startRecording, stopRecording]);

  // Browser support check
  if (!supported) {
    const { browser } = getBrowserSupport();
    return (
      <div className="mic-button-container">
        <div className="mic-unsupported">
          Speech recognition not supported in {browser}.
          <br />
          Please use Chrome, Edge, or Safari.
        </div>
      </div>
    );
  }

  return (
    <div className="mic-button-container">
      <button
        className={`mic-button ${isListening ? 'listening' : ''} ${disabled ? 'disabled' : ''}`}
        onMouseDown={startRecording}
        onMouseUp={stopRecording}
        onMouseLeave={isListening ? stopRecording : undefined}
        onTouchStart={startRecording}
        onTouchEnd={stopRecording}
        disabled={disabled}
        title="Hold to talk (or hold Spacebar)"
      >
        <div className="mic-icon">
          {isListening ? (
            <svg viewBox="0 0 24 24" fill="currentColor" width="32" height="32">
              <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z" />
              <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" />
              <circle cx="12" cy="11" r="6" fill="none" stroke="currentColor" strokeWidth="2" className="pulse-ring" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="currentColor" width="32" height="32">
              <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z" />
              <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" />
            </svg>
          )}
        </div>
        <span className="mic-label">
          {isListening ? 'Listening...' : 'Hold to Talk'}
        </span>
        <span className="mic-hint">Spacebar</span>
      </button>

      {/* Interim transcript display */}
      {interimText && (
        <div className="mic-transcript">
          <span className="transcript-label">Heard:</span>
          <span className="transcript-text">"{interimText}"</span>
        </div>
      )}

      {/* Error display */}
      {error && (
        <div className="mic-error">
          {error}
        </div>
      )}
    </div>
  );
}
