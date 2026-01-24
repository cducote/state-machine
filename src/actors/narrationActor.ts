/**
 * Narration Actor - LLM-powered response generation
 * 
 * This is the ONLY LLM usage in the application.
 * Uses Ollama with phi3:mini to generate short spoken lines.
 * 
 * Features:
 * - Strict timeout (600ms) with fallback to response bank
 * - JSON output validation
 * - Response caching by (kind + context hash)
 * - Graceful degradation if Ollama unavailable
 */

import { fromPromise } from 'xstate';
import type { NarrationRequest, NarrationKind } from '../machine/types';
import { pickRandom } from '../util/random';
import { timeout } from '../util/time';
import {
  wakeLines,
  askVibeLines,
  auditionIntroLines,
  unsureLines,
  fallbackEnabledLines,
  jammingLines,
  bargeInLines,
  sessionEndLines,
  auditionCompleteLines,
  feedbackLines,
  clarifyBpmLines,
  clarifyPowerHandLines,
  clarifyBothLines,
  replayAllLines,
  replayOneLines,
  tempoUpLines,
  tempoDownLines,
  moreOptionsLines,
  moreOptionsIntroLines,
} from '../voice/responseBank';

// ============================================================================
// CONFIGURATION
// ============================================================================

// Use globalThis for environment variables (works in both browser and Node)
const getEnvVar = (key: string, defaultValue: string): string => {
  if (typeof import.meta !== 'undefined' && (import.meta as any).env) {
    return (import.meta as any).env[key] || defaultValue;
  }
  return defaultValue;
};

/** Ollama API base URL */
export const OLLAMA_BASE_URL = getEnvVar('VITE_OLLAMA_BASE_URL', 'http://localhost:11434');

/** Model to use for narration */
export const NARRATION_MODEL = 'phi3:mini';

/** Timeout for LLM requests in ms (5s to allow for slower local models) */
export const NARRATION_TIMEOUT_MS = 5000;

/** Enable/disable LLM narration (falls back to response bank if disabled) */
export const NARRATION_ENABLED = getEnvVar('VITE_NARRATION_ENABLED', 'false') === 'true';

// ============================================================================
// FALLBACK RESPONSE BANKS
// ============================================================================

const FALLBACK_BANKS: Record<NarrationKind, string[]> = {
  wake: wakeLines,
  askVibe: askVibeLines,
  auditionIntro: auditionIntroLines,
  unsure: unsureLines,
  fallback: fallbackEnabledLines,
  jamming: jammingLines,
  bargeIn: bargeInLines,
  sessionEnd: sessionEndLines,
  candidateCallout: [
    'Here are your options, dude',
    'Check these out, bro',
    'Three grooves coming up',
  ],
  auditionComplete: auditionCompleteLines,
  feedback: feedbackLines,
  clarifyBpm: clarifyBpmLines,
  clarifyPowerHand: clarifyPowerHandLines,
  clarifyBoth: clarifyBothLines,
  replayAll: replayAllLines,
  replayOne: replayOneLines,
  tempoUp: tempoUpLines,
  tempoDown: tempoDownLines,
  moreOptions: moreOptionsLines,
  moreOptionsIntro: moreOptionsIntroLines,
};

// ============================================================================
// RESPONSE CACHE
// ============================================================================

const responseCache = new Map<string, string>();

function getCacheKey(request: NarrationRequest): string {
  const parts: string[] = [request.kind];
  if (request.candidates) {
    parts.push(request.candidates.map(c => c.id).join(','));
  }
  if (request.tempoBpm) {
    parts.push(`tempo:${request.tempoBpm}`);
  }
  if (request.selectedGroove) {
    parts.push(`selected:${request.selectedGroove}`);
  }
  return parts.join('|');
}

// ============================================================================
// PROMPT TEMPLATES
// ============================================================================

function buildPrompt(request: NarrationRequest): string {
  const baseInstruction = `You are Animal, a chill drummer AI assistant. Generate a short, casual spoken line (5-15 words max). Respond ONLY with valid JSON: {"line": "your response here"}`;
  
  switch (request.kind) {
    case 'wake':
      return `${baseInstruction}\n\nContext: User just said your wake word. Greet them casually like a friendly drummer.`;
    
    case 'askVibe':
      return `${baseInstruction}\n\nContext: Starting a new jam session. Ask what kind of groove/vibe they want today.`;
    
    case 'auditionIntro':
      return `${baseInstruction}\n\nContext: You found 3 groove options and are about to play them. Introduce the audition.`;
    
    case 'unsure':
      return `${baseInstruction}\n\nContext: You couldn't understand which groove they picked. Ask them to repeat (A, B, or C).`;
    
    case 'fallback':
      return `${baseInstruction}\n\nContext: Voice recognition failed twice. Tell them to use the buttons to pick a groove.`;
    
    case 'jamming':
      const grooveInfo = request.selectedGroove ? `They picked groove ${request.selectedGroove}.` : '';
      return `${baseInstruction}\n\nContext: ${grooveInfo} Confirm their choice enthusiastically and say you're looping it.`;
    
    case 'bargeIn':
      return `${baseInstruction}\n\nContext: User interrupted the playback. Acknowledge the pause and ask what they need.`;
    
    case 'sessionEnd':
      return `${baseInstruction}\n\nContext: Jam session is ending. Say a casual goodbye.`;
    
    case 'candidateCallout':
      if (request.candidates && request.candidates.length > 0) {
        const candidateList = request.candidates.map(c => `${c.id}: ${c.title}`).join(', ');
        return `${baseInstruction}\n\nContext: Announcing 3 groove candidates: ${candidateList}. Briefly introduce them.`;
      }
      return `${baseInstruction}\n\nContext: Introducing 3 groove options. Keep it brief.`;
    
    default:
      return `${baseInstruction}\n\nContext: Say something brief and friendly.`;
  }
}

// ============================================================================
// OLLAMA API
// ============================================================================

interface OllamaResponse {
  response: string;
  done: boolean;
}

async function callOllama(prompt: string): Promise<string> {
  const response = await fetch(`${OLLAMA_BASE_URL}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: NARRATION_MODEL,
      prompt,
      stream: false,
      options: {
        temperature: 0.7,
        num_predict: 50, // Limit output length
      },
    }),
  });
  
  if (!response.ok) {
    throw new Error(`Ollama API error: ${response.status}`);
  }
  
  const data: OllamaResponse = await response.json();
  return data.response;
}

/**
 * Parse and validate JSON response from LLM
 */
function parseNarrationResponse(raw: string): string | null {
  try {
    // Try to extract JSON from response (LLM might include extra text)
    const jsonMatch = raw.match(/\{[^}]*"line"[^}]*\}/);
    if (!jsonMatch) return null;
    
    const parsed = JSON.parse(jsonMatch[0]);
    if (typeof parsed.line === 'string' && parsed.line.length > 0 && parsed.line.length < 200) {
      return parsed.line;
    }
    return null;
  } catch {
    return null;
  }
}

// ============================================================================
// NARRATION ACTOR
// ============================================================================

/**
 * Get a narration line (with LLM if enabled, otherwise fallback)
 *
 * IMPORTANT: Fallback responses are NEVER cached - they should be
 * freshly randomized each time to keep Animal's responses dynamic.
 * Only successful LLM responses are cached (since they're expensive).
 */
async function getNarrationLine(request: NarrationRequest): Promise<string> {
  // If narration disabled, always use fresh random fallback (no cache)
  if (!NARRATION_ENABLED) {
    console.log('[NarrationActor] LLM disabled, using fresh fallback');
    return pickRandom(FALLBACK_BANKS[request.kind]);
  }

  // Check cache for LLM responses only
  const cacheKey = getCacheKey(request);
  const cached = responseCache.get(cacheKey);
  if (cached) {
    console.log('[NarrationActor] Cache hit:', cacheKey);
    return cached;
  }

  try {
    // Build prompt and call Ollama with timeout
    const prompt = buildPrompt(request);
    console.log('[NarrationActor] Calling Ollama...');

    const rawResponse = await timeout(
      callOllama(prompt),
      NARRATION_TIMEOUT_MS,
      'Narration timeout'
    );

    // Parse and validate response
    const line = parseNarrationResponse(rawResponse);
    if (line) {
      console.log('[NarrationActor] LLM response:', line);
      // Only cache successful LLM responses
      responseCache.set(cacheKey, line);
      return line;
    }

    console.log('[NarrationActor] Invalid LLM response, using fallback');
  } catch (error) {
    console.log('[NarrationActor] LLM error, using fallback:', error);
  }

  // Fallback to response bank - NOT cached for dynamic variety
  return pickRandom(FALLBACK_BANKS[request.kind]);
}

/**
 * Narration actor - generates spoken lines
 */
export const narrationActor = fromPromise(async ({ input }: { input: NarrationRequest }) => {
  console.log('[NarrationActor] Request:', input.kind);
  const line = await getNarrationLine(input);
  return { line };
});

// ============================================================================
// UTILITY EXPORTS
// ============================================================================

export { getNarrationLine, parseNarrationResponse, FALLBACK_BANKS };

/**
 * Clear the narration cache (useful for testing)
 */
export function clearNarrationCache(): void {
  responseCache.clear();
}

/**
 * Get fallback line directly (synchronous)
 */
export function getFallbackLine(kind: NarrationKind): string {
  return pickRandom(FALLBACK_BANKS[kind]);
}
