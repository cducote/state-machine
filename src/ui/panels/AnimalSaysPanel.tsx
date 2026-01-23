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
        <svg className='animal' viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
  <circle cx="100" cy="100" r="95" fill="#FF4444" opacity="0.1"/>
  <path d="M45 75Q35 90 30 110Q28 125 32 135L38 130Q36 115 40 100Q43 85 45 75ZM55 70Q48 95 45 115Q43 130 46 145L52 140Q50 125 53 105Q56 85 55 70ZM68 65Q63 90 60 115Q58 135 60 150L66 145Q65 130 68 110Q70 85 68 65ZM155 75Q165 90 170 110Q172 125 168 135L162 130Q164 115 160 100Q157 85 155 75ZM145 70Q152 95 155 115Q157 130 154 145L148 140Q150 125 147 105Q144 85 145 70ZM132 65Q137 90 140 115Q142 135 140 150L134 145Q135 130 132 110Q130 85 132 65ZM75 65Q70 45 68 30L73 35Q76 50 75 65ZM90 60Q90 35 92 20L95 25Q93 45 90 60ZM110 60Q110 35 108 20L105 25Q107 45 110 60ZM125 65Q130 45 132 30L127 35Q124 50 125 65Z" fill="#FF4444"/>
  <ellipse cx="100" cy="105" rx="50" ry="55" fill="#FF4444"/>
  <ellipse cx="85" cy="95" rx="12" ry="18" fill="#1A1A1A"/>
  <ellipse cx="115" cy="95" rx="12" ry="18" fill="#1A1A1A"/>
  <circle cx="88" cy="90" r="3" fill="white" opacity="0.9"/>
  <circle cx="118" cy="90" r="3" fill="white" opacity="0.9"/>
  <ellipse cx="100" cy="128" rx="22" ry="18" fill="#1A1A1A"/>
  <path d="M82 118L86 128L90 118ZM92 118L96 128L100 118ZM100 118L104 128L108 118ZM110 118L114 128L118 118ZM85 138L89 128L93 138ZM95 138L99 128L103 138ZM105 138L109 128L113 138Z" fill="white"/>
  <ellipse cx="100" cy="130" rx="8" ry="7" fill="#FF4444"/>
</svg>
        <h2>Animal Says</h2>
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
