/**
 * STT Adapter - Browser Speech-to-Text using Web Speech API
 *
 * Uses the browser's built-in SpeechRecognition API.
 * Works in Chrome, Edge, and Safari. Firefox has limited support.
 */

// ============================================================================
// TRANSCRIPT NORMALIZATION
// ============================================================================

/**
 * Normalize transcript to fix common STT errors
 * - "1:20 BPM" → "120 BPM" (colon in numbers before BPM)
 * - "1:20 bpm" → "120 bpm"
 * - "4:4" time signature is handled separately in grooveParser
 */
export function normalizeTranscript(text: string): string {
  let normalized = text;

  // Fix colon in BPM numbers: "1:20 BPM" → "120 BPM", "1:00 bpm" → "100 bpm"
  // Match pattern: digit(s):digit(s) followed by space and "bpm" (case insensitive)
  normalized = normalized.replace(/(\d):(\d{1,2})(\s*bpm)/gi, '$1$2$3');

  // Also fix standalone colon-numbers that look like BPM (2-3 digits total)
  // "at 1:20" → "at 120", "around 1:10" → "around 110"
  normalized = normalized.replace(/\b(\d):(\d{2})\b/g, (match, p1, p2) => {
    const combined = p1 + p2;
    const num = parseInt(combined, 10);
    // Only convert if it's in BPM range (60-220)
    if (num >= 60 && num <= 220) {
      return combined;
    }
    return match;
  });

  return normalized;
}

// ============================================================================
// TYPES
// ============================================================================

export interface STTResult {
  transcript: string;
  confidence: number;
  isFinal: boolean;
}

export interface STTCallbacks {
  onResult: (result: STTResult) => void;
  onStart: () => void;
  onEnd: () => void;
  onError: (error: string) => void;
}

// ============================================================================
// WEB SPEECH API TYPES
// ============================================================================

// Browser-specific SpeechRecognition types
interface SpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}

interface SpeechRecognitionResultList {
  length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
  length: number;
  isFinal: boolean;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string;
  message: string;
}

interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onstart: ((this: SpeechRecognition, ev: Event) => void) | null;
  onend: ((this: SpeechRecognition, ev: Event) => void) | null;
  onresult: ((this: SpeechRecognition, ev: SpeechRecognitionEvent) => void) | null;
  onerror: ((this: SpeechRecognition, ev: SpeechRecognitionErrorEvent) => void) | null;
  onaudiostart: ((this: SpeechRecognition, ev: Event) => void) | null;
  onspeechstart: ((this: SpeechRecognition, ev: Event) => void) | null;
}

interface SpeechRecognitionConstructor {
  new(): SpeechRecognition;
}

// ============================================================================
// STATE
// ============================================================================

let recognition: SpeechRecognition | null = null;
let isListening = false;
let callbacks: STTCallbacks | null = null;

// ============================================================================
// BROWSER DETECTION
// ============================================================================

function getSpeechRecognition(): SpeechRecognitionConstructor | null {
  // Check for standard API first, then webkit prefix
  const windowWithSpeech = window as Window & {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };

  return windowWithSpeech.SpeechRecognition || windowWithSpeech.webkitSpeechRecognition || null;
}

export function isSTTSupported(): boolean {
  return getSpeechRecognition() !== null;
}

// ============================================================================
// INITIALIZATION
// ============================================================================

function initRecognition(): boolean {
  if (recognition) return true;

  const SpeechRecognitionClass = getSpeechRecognition();
  if (!SpeechRecognitionClass) {
    console.error('[STT] Speech recognition not supported in this browser');
    return false;
  }

  recognition = new SpeechRecognitionClass();

  // Configure recognition
  recognition.continuous = true;  // Keep listening until stopped
  recognition.interimResults = true;  // Get results while speaking
  recognition.lang = 'en-US';
  recognition.maxAlternatives = 1;

  // Event handlers
  recognition.onstart = () => {
    console.log('[STT] Started listening');
    isListening = true;
    callbacks?.onStart();
  };

  recognition.onend = () => {
    console.log('[STT] Stopped listening');
    isListening = false;
    callbacks?.onEnd();
  };

  recognition.onresult = (event: SpeechRecognitionEvent) => {
    // Combine ALL result segments to get the full transcript
    // The Web Speech API gives us an array of segments, each can be final or interim
    let finalTranscript = '';
    let interimTranscript = '';

    for (let i = 0; i < event.results.length; i++) {
      const result = event.results[i];
      const transcript = result[0].transcript;

      if (result.isFinal) {
        finalTranscript += transcript;
      } else {
        interimTranscript += transcript;
      }
    }

    // Combine final + interim for the full current text
    const fullTranscript = (finalTranscript + interimTranscript).trim();

    if (fullTranscript) {
      // Normalize transcript to fix common STT errors
      const normalizedTranscript = normalizeTranscript(fullTranscript);

      // Determine if all results are final
      const allFinal = interimTranscript === '';

      const sttResult: STTResult = {
        transcript: normalizedTranscript,
        confidence: event.results[event.results.length - 1][0].confidence,
        isFinal: allFinal,
      };

      console.log('[STT]', `"${sttResult.transcript}"`);
      callbacks?.onResult(sttResult);
    }
  };

  recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
    console.error('[STT] Error:', event.error);

    // Map error codes to user-friendly messages
    const errorMessages: Record<string, string> = {
      'no-speech': 'No speech detected',
      'audio-capture': 'Microphone not available',
      'not-allowed': 'Microphone permission denied',
      'network': 'Network error',
      'aborted': 'Recognition aborted',
      'service-not-allowed': 'Speech recognition service not allowed',
    };

    const message = errorMessages[event.error] || `Unknown error: ${event.error}`;
    callbacks?.onError(message);
  };

  return true;
}

// ============================================================================
// PUBLIC API
// ============================================================================

/**
 * Start listening for speech
 */
export function startListening(cbs: STTCallbacks): boolean {
  callbacks = cbs;

  if (!initRecognition()) {
    callbacks.onError('Speech recognition not supported');
    return false;
  }

  if (isListening) {
    console.log('[STT] Already listening');
    return true;
  }

  try {
    recognition!.start();
    return true;
  } catch (error) {
    console.error('[STT] Failed to start:', error);
    callbacks.onError('Failed to start speech recognition');
    return false;
  }
}

/**
 * Stop listening for speech
 */
export function stopListening(): void {
  if (!recognition || !isListening) {
    return;
  }

  try {
    recognition.stop();
  } catch (error) {
    console.error('[STT] Failed to stop:', error);
  }
}

/**
 * Check if currently listening
 */
export function getIsListening(): boolean {
  return isListening;
}

/**
 * Get browser support info
 */
export function getBrowserSupport(): { supported: boolean; browser: string } {
  const userAgent = navigator.userAgent;
  let browser = 'Unknown';

  if (userAgent.includes('Chrome')) browser = 'Chrome';
  else if (userAgent.includes('Safari')) browser = 'Safari';
  else if (userAgent.includes('Firefox')) browser = 'Firefox';
  else if (userAgent.includes('Edge')) browser = 'Edge';

  return {
    supported: isSTTSupported(),
    browser,
  };
}
