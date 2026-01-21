/**
 * Playback Panel - Shows current playback state
 */

import type { AnimalContext, Candidate } from '../../machine/types';

interface PlaybackPanelProps {
  context: AnimalContext;
  isAuditioning: boolean;
  isJamming: boolean;
}

function getCurrentGroove(context: AnimalContext): string {
  if (context.selectedGroove) {
    return `Groove ${context.selectedGroove}`;
  }
  if (context.candidates && context.candidates.length > 0) {
    if (context.auditionIndex >= 0 && context.auditionIndex < context.candidates.length) {
      return context.candidates[context.auditionIndex].title;
    }
  }
  return 'None';
}

export function PlaybackPanel({ context, isAuditioning, isJamming }: PlaybackPanelProps) {
  return (
    <section className="panel playback-panel">
      <h2>Playback</h2>
      {isAuditioning ? (
        <div className="playback-info auditioning">
          <div className="playback-status">▶️ AUDITIONING</div>
          <div className="playback-groove">
            <strong>Current:</strong> {getCurrentGroove(context)}
          </div>
          <div className="playback-index">
            <strong>Index:</strong> {context.auditionIndex} (0=A, 1=B, 2=C)
          </div>
          <div className="playback-bars">
            <strong>Bars Remaining:</strong> {context.barsRemaining}
          </div>
          <div className="progress-bar">
            <div 
              className="progress-fill" 
              style={{ width: `${((context.auditionBars - context.barsRemaining) / context.auditionBars) * 100}%` }}
            />
          </div>
        </div>
      ) : isJamming ? (
        <div className="playback-info jamming">
          <div className="playback-status">🔁 JAMMING</div>
          <div className="playback-groove">
            <strong>Groove:</strong> {getCurrentGroove(context)}
          </div>
          <div className="playback-loop">
            <strong>Loop Bars:</strong> {context.loopBarsPlayed}
          </div>
        </div>
      ) : (
        <div className="playback-info idle">
          <div className="playback-status">⏹ STOPPED</div>
          {context.selectedGroove && (
            <div className="playback-groove">
              <strong>Last Groove:</strong> Groove {context.selectedGroove}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

// ============================================================================
// CANDIDATES SUB-PANEL
// ============================================================================

interface CandidatesPanelProps {
  candidates: Candidate[];
  auditionIndex: number;
  selectedGroove: string | null;
  isAuditioning: boolean;
}

export function CandidatesPanel({ candidates, auditionIndex, selectedGroove, isAuditioning }: CandidatesPanelProps) {
  return (
    <section className="panel candidates-panel">
      <h2>Candidates</h2>
      <div className="candidates-list">
        {candidates.map((c, i) => (
          <div 
            key={c.id} 
            className={`candidate ${i === auditionIndex && isAuditioning ? 'active' : ''} ${c.id === selectedGroove ? 'selected' : ''}`}
          >
            <div className="candidate-id">{c.id}</div>
            <div className="candidate-info">
              <div className="candidate-title">{c.title}</div>
              <div className="candidate-desc">{c.description}</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
