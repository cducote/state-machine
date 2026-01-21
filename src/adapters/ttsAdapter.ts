/**
 * TTS Adapter - ElevenLabs Text-to-Speech
 * 
 * Speaks text using ElevenLabs API.
 */

// ============================================================================
// CONFIGURATION
// ============================================================================

const ELEVENLABS_API_KEY = import.meta.env.VITE_ELEVENLABS_API_KEY;
const VOICE_ID = import.meta.env.VITE_ELEVENLABS_VOICE_ID;
const MODEL_ID = 'eleven_turbo_v2_5'; // Fast model for low latency

// ============================================================================
// STATE
// ============================================================================

let currentAudio: HTMLAudioElement | null = null;
let isMuted = false;

// ============================================================================
// MAIN FUNCTION
// ============================================================================

/**
 * Speak text using ElevenLabs TTS
 */
export async function speak(text: string): Promise<void> {
  if (isMuted || !text) return;
  
  // Stop any currently playing audio
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  
  try {
    console.log('[TTS] Speaking:', text);
    
    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': ELEVENLABS_API_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text,
          model_id: MODEL_ID,
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
          },
        }),
      }
    );
    
    if (!response.ok) {
      const error = await response.text();
      console.error('[TTS] API error:', response.status, error);
      return;
    }
    
    const audioBlob = await response.blob();
    const audioUrl = URL.createObjectURL(audioBlob);
    
    currentAudio = new Audio(audioUrl);
    currentAudio.onended = () => {
      URL.revokeObjectURL(audioUrl);
      currentAudio = null;
    };
    
    await currentAudio.play();
    console.log('[TTS] Playing audio');
  } catch (error) {
    console.error('[TTS] Error:', error);
  }
}

/**
 * Stop any currently playing audio
 */
export function stopSpeaking(): void {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
    console.log('[TTS] Stopped');
  }
}

/**
 * Mute/unmute TTS
 */
export function setMuted(muted: boolean): void {
  isMuted = muted;
  if (muted) {
    stopSpeaking();
  }
  console.log('[TTS] Muted:', muted);
}

/**
 * Check if TTS is muted
 */
export function getMuted(): boolean {
  return isMuted;
}
