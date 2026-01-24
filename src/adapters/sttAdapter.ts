/**
 * STT Adapter - Speech-to-Text
 *
 * In browser: Uses the browser's built-in SpeechRecognition API.
 * In Electron: Uses native macOS Speech framework via Python subprocess.
 *
 * Works in Chrome, Edge, and Safari. Firefox has limited support.
 * Electron uses native STT to avoid network errors with Web Speech API.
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
let useNativeSTT = false; // Flag for Electron native STT
let sttSupportChecked = false; // Only check/log once
let nativeListenersInitialized = false; // Only register listeners once
let lastStartTime = 0; // Debounce protection
const START_DEBOUNCE_MS = 300; // Minimum time between start calls
let prewarmInProgress = false; // Prevent duplicate prewarm calls
let prewarmComplete = false; // Track if prewarm finished

// ============================================================================
// ENVIRONMENT DETECTION
// ============================================================================

/**
 * Check if running in Electron
 */
export function isElectronEnvironment(): boolean {
  return typeof window !== 'undefined' && !!window.electronAPI?.isElectron;
}

/**
 * Get Web Speech API constructor
 */
function getSpeechRecognition(): SpeechRecognitionConstructor | null {
  // Check for standard API first, then webkit prefix
  const windowWithSpeech = window as Window & {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };

  return windowWithSpeech.SpeechRecognition || windowWithSpeech.webkitSpeechRecognition || null;
}

/**
 * Check if STT is supported
 * In Electron: Use native STT (always available on macOS)
 * In browser: Check for Web Speech API
 */
export function isSTTSupported(): boolean {
  if (isElectronEnvironment()) {
    // Only log once
    if (!sttSupportChecked) {
      console.log('[STT] Running in Electron - using native STT');
      sttSupportChecked = true;
    }
    useNativeSTT = true;
    return true;
  }
  return getSpeechRecognition() !== null;
}

// ============================================================================
// NATIVE STT (ELECTRON)
// ============================================================================

const NATIVE_STT_CONFIG = {
  pythonPath: './_logic-automation/venv/bin/python3',  // Python from venv
  controllerPath: './_logic-automation/stt_whisper.py',  // Whisper-based STT
};

/**
 * Initialize native STT listeners (only once)
 */
function initNativeSTT(): void {
  // Only initialize listeners once to prevent buildup
  if (nativeListenersInitialized) return;

  const api = window.electronAPI;
  if (!api) return;

  nativeListenersInitialized = true;

  // Register callbacks
  api.onSTTInterim((data) => {
    const normalizedTranscript = normalizeTranscript(data.transcript);
    callbacks?.onResult({
      transcript: normalizedTranscript,
      confidence: 0.8,
      isFinal: false,
    });
  });

  api.onSTTFinal((data) => {
    const normalizedTranscript = normalizeTranscript(data.transcript);
    callbacks?.onResult({
      transcript: normalizedTranscript,
      confidence: 0.95,
      isFinal: true,
    });
  });

  api.onSTTReady(() => {
    // Model is loaded and warm - don't call onStart here, wait for recording
  });

  api.onSTTRecording(() => {
    // Recording started - call onStart for UI feedback
    isListening = true;
    callbacks?.onStart();
  });

  api.onSTTStopped(() => {
    isListening = false;
    callbacks?.onEnd();
  });

  api.onSTTError((data) => {
    console.error('[STT] Error:', data.error);

    // If permission error, auto-open settings
    if (data.error.includes('permission') || data.error.includes('Permission')) {
      api.openSTTSettings(NATIVE_STT_CONFIG).catch(console.error);
      callbacks?.onError('Speech permission required. Please enable in System Settings and try again.');
    } else {
      callbacks?.onError(data.error);
    }
  });
}

/**
 * Start native STT
 */
async function startNativeSTT(cbs: STTCallbacks): Promise<boolean> {
  callbacks = cbs;

  const api = window.electronAPI;
  if (!api) {
    cbs.onError('Electron API not available');
    return false;
  }

  // Debounce rapid start calls
  const now = Date.now();
  if (now - lastStartTime < START_DEBOUNCE_MS) {
    return false;
  }
  lastStartTime = now;

  if (isListening) {
    return true;
  }

  // Initialize listeners
  initNativeSTT();

  try {
    const result = await api.startSTT(NATIVE_STT_CONFIG);
    if (!result.success) {
      cbs.onError(result.error || 'Failed to start native STT');
      return false;
    }
    return true;
  } catch (error) {
    console.error('[STT] Failed to start:', error);
    cbs.onError('Failed to start native speech recognition');
    return false;
  }
}

/**
 * Stop native STT
 */
async function stopNativeSTT(): Promise<void> {
  const api = window.electronAPI;
  if (!api) return;

  // Always try to stop, even if isListening is false
  isListening = false;

  try {
    await api.stopSTT();
  } catch (error) {
    console.error('[STT] Failed to stop:', error);
  }
}

// ============================================================================
// WEB SPEECH API IMPLEMENTATION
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
    isListening = true;
    callbacks?.onStart();
  };

  recognition.onend = () => {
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
 * Pre-warm STT system for faster first response
 * - In Electron: Initializes listeners and starts Python process in background
 * - In Browser: Creates the SpeechRecognition object
 *
 * Call this on component mount to avoid lag on first spacebar press.
 * Returns a promise that resolves when STT is ready.
 */
export async function prewarmSTT(): Promise<boolean> {
  // Prevent duplicate calls
  if (prewarmComplete) return true;
  if (prewarmInProgress) return true;
  prewarmInProgress = true;

  if (useNativeSTT || isElectronEnvironment()) {
    useNativeSTT = true;
    const api = window.electronAPI;
    if (!api) {
      prewarmInProgress = false;
      return false;
    }

    // Initialize listeners (idempotent - only runs once)
    initNativeSTT();

    // Start the Python process to load the Whisper model
    try {
      const result = await api.prewarmSTT?.(NATIVE_STT_CONFIG);
      prewarmComplete = result?.success ?? false;
      prewarmInProgress = false;
      return prewarmComplete;
    } catch (error) {
      prewarmInProgress = false;
      return false;
    }
  }

  // For Web Speech API, just initialize the recognition object
  const success = initRecognition();
  prewarmComplete = success;
  prewarmInProgress = false;
  return success;
}

/**
 * Start listening for speech
 * Uses native STT in Electron, Web Speech API in browser
 */
export function startListening(cbs: STTCallbacks): boolean {
  // Check if we should use native STT
  if (useNativeSTT || isElectronEnvironment()) {
    useNativeSTT = true;
    // Start native STT (async, but we return immediately)
    startNativeSTT(cbs);
    return true;
  }

  // Use Web Speech API
  callbacks = cbs;

  if (!initRecognition()) {
    callbacks.onError('Speech recognition not supported');
    return false;
  }

  if (isListening) {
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
  if (useNativeSTT) {
    stopNativeSTT();
    return;
  }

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
export function getBrowserSupport(): { supported: boolean; browser: string; native: boolean } {
  const userAgent = navigator.userAgent;
  let browser = 'Unknown';

  if (userAgent.includes('Chrome')) browser = 'Chrome';
  else if (userAgent.includes('Safari')) browser = 'Safari';
  else if (userAgent.includes('Firefox')) browser = 'Firefox';
  else if (userAgent.includes('Edge')) browser = 'Edge';

  const isElectron = isElectronEnvironment();
  if (isElectron) browser = 'Electron';

  return {
    supported: isSTTSupported(),
    browser,
    native: isElectron,
  };
}
