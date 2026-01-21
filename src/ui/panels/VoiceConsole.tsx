/**
 * Voice Console - Simulated voice command buttons
 */

import type { GrooveId } from '../../machine/types';

// ============================================================================
// BUTTON DATA
// ============================================================================

export interface VoiceButton {
  label: string;
  utterance: string;
  category: 'wake' | 'session' | 'request' | 'selection' | 'control' | 'unclear';
}

export const voiceButtons: VoiceButton[] = [
  // Wake
  { label: '"animal"', utterance: 'animal', category: 'wake' },
  
  // Session
  { label: '"start a new session"', utterance: 'start a new session', category: 'session' },
  { label: '"new session"', utterance: 'new session', category: 'session' },
  { label: '"new sesh"', utterance: 'new sesh', category: 'session' },
  { label: '"end session"', utterance: 'end session', category: 'session' },
  
  // Request
  { label: '"play a chill rock beat at 112 BPM, keep it on the ride cymbal"', utterance: 'play a chill rock beat at 112 BPM, keep it on the ride cymbal', category: 'request' },
  
  // Selection - Letters
  { label: '"A"', utterance: 'A', category: 'selection' },
  { label: '"B"', utterance: 'B', category: 'selection' },
  { label: '"C"', utterance: 'C', category: 'selection' },
  
  // Selection - Groove prefix
  { label: '"groove A"', utterance: 'groove A', category: 'selection' },
  { label: '"groove B"', utterance: 'groove B', category: 'selection' },
  { label: '"groove C"', utterance: 'groove C', category: 'selection' },
  
  // Selection - Ordinals
  { label: '"first"', utterance: 'first', category: 'selection' },
  { label: '"second"', utterance: 'second', category: 'selection' },
  { label: '"third"', utterance: 'third', category: 'selection' },
  
  // Control
  { label: 'BARGE_IN', utterance: '__BARGE_IN__', category: 'control' },
  { label: 'STOP', utterance: '__STOP__', category: 'control' },
  
  // Unclear
  { label: '"gibberish / unclear"', utterance: 'gibberish', category: 'unclear' },
];

// ============================================================================
// COMPONENT
// ============================================================================

interface VoiceConsoleProps {
  onVoiceButton: (button: VoiceButton) => void;
  onFallbackSelect: (groove: GrooveId) => void;
  showFallback: boolean;
}

export function VoiceConsole({ onVoiceButton, onFallbackSelect, showFallback }: VoiceConsoleProps) {
  const buttonsByCategory = (category: VoiceButton['category']) => 
    voiceButtons.filter(b => b.category === category);
  
  return (
    <section className="panel voice-console">
      <h2>Voice Command Console</h2>
      <p className="panel-hint">Click a button to simulate speaking that phrase</p>
      
      <div className="button-group">
        <h3>Wake Word</h3>
        {buttonsByCategory('wake').map(b => (
          <button key={b.utterance} onClick={() => onVoiceButton(b)} className="voice-btn wake">
            {b.label}
          </button>
        ))}
      </div>
      
      <div className="button-group">
        <h3>Session Commands</h3>
        {buttonsByCategory('session').map(b => (
          <button key={b.utterance} onClick={() => onVoiceButton(b)} className="voice-btn session">
            {b.label}
          </button>
        ))}
      </div>
      
      <div className="button-group">
        <h3>Groove Request</h3>
        {buttonsByCategory('request').map(b => (
          <button key={b.utterance} onClick={() => onVoiceButton(b)} className="voice-btn request">
            {b.label}
          </button>
        ))}
      </div>
      
      <div className="button-group">
        <h3>Selection (during audition)</h3>
        <div className="selection-grid">
          {buttonsByCategory('selection').map(b => (
            <button key={b.utterance} onClick={() => onVoiceButton(b)} className="voice-btn selection">
              {b.label}
            </button>
          ))}
        </div>
      </div>
      
      <div className="button-group">
        <h3>Simulate Unclear Speech</h3>
        {buttonsByCategory('unclear').map(b => (
          <button key={b.utterance} onClick={() => onVoiceButton(b)} className="voice-btn unclear">
            {b.label}
          </button>
        ))}
      </div>
      
      <div className="button-group">
        <h3>Global Controls</h3>
        {buttonsByCategory('control').map(b => (
          <button key={b.utterance} onClick={() => onVoiceButton(b)} className="voice-btn control">
            {b.label}
          </button>
        ))}
      </div>
      
      {/* Fallback buttons - only shown when voice fails */}
      {showFallback && (
        <div className="button-group fallback-group">
          <h3>⚠️ Fallback Selection (voice failed)</h3>
          <div className="fallback-buttons">
            <button onClick={() => onFallbackSelect('A')} className="voice-btn fallback">
              Select Groove A
            </button>
            <button onClick={() => onFallbackSelect('B')} className="voice-btn fallback">
              Select Groove B
            </button>
            <button onClick={() => onFallbackSelect('C')} className="voice-btn fallback">
              Select Groove C
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
