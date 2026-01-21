/**
 * Animal Says Panel - Displays what Animal is "saying"
 */

import { useState } from 'react';
import { getMuted, setMuted } from '../../adapters/ttsAdapter';

interface AnimalSaysPanelProps {
  line: string;
}

export function AnimalSaysPanel({ line }: AnimalSaysPanelProps) {
  const [isMuted, setIsMuted] = useState(getMuted());

  const handleMuteToggle = () => {
    const newMuted = !isMuted;
    setMuted(newMuted);
    setIsMuted(newMuted);
  };

  return (
    <section className="panel animal-says">
      <div className="panel-header-row">
        <h2>🐾 Animal Says</h2>
        <button 
          className={`mute-toggle ${isMuted ? 'muted' : ''}`}
          onClick={handleMuteToggle}
          title={isMuted ? 'Unmute TTS' : 'Mute TTS'}
        >
          {isMuted ? '🔇' : '🔊'}
        </button>
      </div>
      <div className="animal-speech">
        {line ? (
          <p className="speech-bubble">{line}</p>
        ) : (
          <p className="speech-empty">(Animal is quiet)</p>
        )}
      </div>
    </section>
  );
}
