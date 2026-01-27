/**
 * QueryTerminal - Retro Pip-Boy style terminal display for search queries
 *
 * A vintage terminal aesthetic component that shows live query data including:
 * - Voice input received
 * - Parsed filter criteria
 * - Search results count
 * - Candidate selection with scores
 * - Score breakdown details
 */

import type { SearchLogData, GrooveFilter, ScoreBreakdown } from '../../database/types';

interface QueryTerminalProps {
  searchLog: SearchLogData | null;
  totalGrooves: number;
  isSessionActive: boolean;
  onClose?: () => void;
}

/**
 * Format a filter field for terminal display
 */
function formatFilterField(label: string, value: string | number | undefined | null, suffix?: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  const displayValue = suffix ? `${value} ${suffix}` : String(value);
  return `${label.padEnd(14, '.')} ${displayValue}`;
}

/**
 * Truncate text to fit terminal width
 */
function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength - 3) + '...';
}

/**
 * Pad string to fixed width
 */
function pad(text: string, width: number, align: 'left' | 'right' | 'center' = 'left'): string {
  const str = String(text);
  if (str.length >= width) return str.slice(0, width);
  const padding = width - str.length;
  switch (align) {
    case 'right':
      return ' '.repeat(padding) + str;
    case 'center':
      const left = Math.floor(padding / 2);
      return ' '.repeat(left) + str + ' '.repeat(padding - left);
    default:
      return str + ' '.repeat(padding);
  }
}

/**
 * Get current timestamp for terminal display
 */
function getTimestamp(): string {
  const now = new Date();
  return now.toLocaleTimeString('en-US', { hour12: false });
}

export function QueryTerminal({ searchLog, totalGrooves, isSessionActive, onClose }: QueryTerminalProps) {
  const timestamp = getTimestamp();
  const statusText = isSessionActive ? 'SESSION: ACTIVE' : 'SESSION: IDLE';

  return (
    <div className="query-terminal">
      {/* Terminal Header */}
      <div className="terminal-header">
        <span className="terminal-title">
          <span className="terminal-decoration">*.*.*</span>
          {' '}ANIMAL QUERY TERMINAL v1.0{' '}
          <span className="terminal-decoration">*.*.*</span>
        </span>
        {onClose && (
          <button className="terminal-close" onClick={onClose} title="Close terminal">
            [X]
          </button>
        )}
      </div>

      <div className="terminal-divider double" />

      {/* Terminal Content */}
      <div className="terminal-content">
        {!searchLog ? (
          <div className="terminal-section">
            <div className="terminal-line prompt">&gt; AWAITING VOICE INPUT...</div>
            <div className="terminal-line muted">   No search performed yet</div>
            <div className="terminal-line" />
            <div className="terminal-line muted">   Say something like:</div>
            <div className="terminal-line muted">   "play a rock beat at 120 BPM hi-hat"</div>
          </div>
        ) : (
          <>
            {/* Voice Input Section */}
            <div className="terminal-section">
              <div className="terminal-line prompt">&gt; VOICE INPUT RECEIVED</div>
              <div className="terminal-line query">   "{truncate(searchLog.query, 52)}"</div>
            </div>

            {/* Filter Section */}
            <div className="terminal-section">
              <div className="terminal-line">
                <span className="prompt">&gt; PARSING FILTER...</span>
                <span className="status-ok">[OK]</span>
              </div>
              <div className="terminal-box">
                <FilterDisplay filter={searchLog.filter} />
              </div>
            </div>

            {/* Search Results Section */}
            <div className="terminal-section">
              <div className="terminal-line">
                <span className="prompt">&gt; EXECUTING SEARCH...</span>
                <span className="status-count">[{searchLog.resultsCount} HITS]</span>
              </div>
            </div>

            {/* Candidates Table Section */}
            {searchLog.candidates.length > 0 && (
              <div className="terminal-section">
                <div className="terminal-line prompt">&gt; CANDIDATE SELECTION</div>
                <CandidatesTable candidates={searchLog.candidates} />
              </div>
            )}

            {/* Score Breakdown Section */}
            {searchLog.candidates.length > 0 && searchLog.candidates[0].scoreBreakdown && (
              <div className="terminal-section">
                <div className="terminal-line prompt">&gt; SCORE BREAKDOWN (Candidate A)</div>
                <ScoreBreakdownDisplay breakdown={searchLog.candidates[0].scoreBreakdown} />
              </div>
            )}
          </>
        )}
      </div>

      {/* Status Bar */}
      <div className="terminal-divider" />
      <div className="terminal-status-bar">
        <span className="status-item">STATUS: {isSessionActive ? 'ACTIVE' : 'IDLE'}</span>
        <span className="status-separator">|</span>
        <span className="status-item">GROOVES: {totalGrooves.toLocaleString()}</span>
        <span className="status-separator">|</span>
        <span className="status-item">{statusText}</span>
        <span className="status-separator">|</span>
        <span className="status-item timestamp">{timestamp}</span>
      </div>
    </div>
  );
}

/**
 * Filter display component with box drawing
 */
function FilterDisplay({ filter }: { filter: GrooveFilter }) {
  const lines: (string | null)[] = [
    formatFilterField('PART', filter.partType),
    formatFilterField('BPM', filter.bpm, filter.bpmTolerance ? `(+/-${filter.bpmTolerance} tolerance)` : undefined),
    formatFilterField('POWER_HAND', filter.powerHand),
    formatFilterField('GENRE', filter.genre),
    filter.genreTags && filter.genreTags.length > 0
      ? formatFilterField('GENRE_TAGS', `[${filter.genreTags.join(', ')}]`)
      : null,
    formatFilterField('TIME_SIG', filter.timeSig),
    formatFilterField('PLAY_STYLE', filter.playStyle),
    filter.intensityMin !== undefined || filter.intensityMax !== undefined
      ? formatFilterField('INTENSITY', `${filter.intensityMin ?? 0}-${filter.intensityMax ?? 20}`)
      : null,
    filter.tags && filter.tags.length > 0
      ? formatFilterField('TAGS', `[${filter.tags.join(', ')}]`)
      : null,
  ].filter(Boolean);

  if (lines.length === 0) {
    lines.push('   (no filters applied)');
  }

  return (
    <div className="filter-box">
      {lines.map((line, i) => (
        <div key={i} className="terminal-line filter-line">{line}</div>
      ))}
    </div>
  );
}

/**
 * Candidates table with ASCII box drawing
 */
function CandidatesTable({ candidates }: { candidates: SearchLogData['candidates'] }) {
  // Table header
  const headerRow = (
    <div className="table-row header">
      <span className="col-id">ID</span>
      <span className="col-name">NAME</span>
      <span className="col-pack">PACK</span>
      <span className="col-bpm">BPM</span>
      <span className="col-score">SCR</span>
    </div>
  );

  return (
    <div className="candidates-table">
      {/* Top border */}
      <div className="table-border top">
        {'='.repeat(4)}{'='}{'='.repeat(26)}{'='}{'='.repeat(8)}{'='}{'='.repeat(5)}{'='}{'='.repeat(5)}
      </div>

      {/* Header */}
      {headerRow}

      {/* Header separator */}
      <div className="table-border mid">
        {'='.repeat(4)}{'='}{'='.repeat(26)}{'='}{'='.repeat(8)}{'='}{'='.repeat(5)}{'='}{'='.repeat(5)}
      </div>

      {/* Data rows */}
      {candidates.map((c) => (
        <div key={c.id} className="table-row">
          <span className="col-id">{c.id}</span>
          <span className="col-name">{truncate(c.name, 24)}</span>
          <span className="col-pack">{truncate(c.packName, 6)}</span>
          <span className="col-bpm">{c.bpm}</span>
          <span className="col-score">{c.score ?? '-'}</span>
        </div>
      ))}

      {/* Bottom border */}
      <div className="table-border bottom">
        {'='.repeat(4)}{'='}{'='.repeat(26)}{'='}{'='.repeat(8)}{'='}{'='.repeat(5)}{'='}{'='.repeat(5)}
      </div>
    </div>
  );
}

/**
 * Score breakdown display in two columns
 */
function ScoreBreakdownDisplay({ breakdown }: { breakdown: ScoreBreakdown }) {
  return (
    <div className="score-breakdown">
      <div className="breakdown-row">
        <span className="breakdown-item">BPM_PROXIMITY... +{pad(String(breakdown.bpmProximity), 3, 'right')}</span>
        <span className="breakdown-item">PART_MATCH...... +{pad(String(breakdown.partTypeMatch), 3, 'right')}</span>
      </div>
      <div className="breakdown-row">
        <span className="breakdown-item">POWER_HAND...... +{pad(String(breakdown.powerHandMatch), 3, 'right')}</span>
        <span className="breakdown-item">GENRE_TAGS...... +{pad(String(breakdown.genreTagsMatch), 3, 'right')}</span>
      </div>
      <div className="breakdown-row">
        <span className="breakdown-item">GENRE_MATCH..... +{pad(String(breakdown.genreMatch), 3, 'right')}</span>
        <span className="breakdown-item">METADATA........ +{pad(String(breakdown.metadataRichness), 3, 'right')}</span>
      </div>
      <div className="breakdown-row">
        <span className="breakdown-item">INTENSITY....... +{pad(String(breakdown.intensityBonus), 3, 'right')}</span>
        <span className="breakdown-item total">TOTAL........... ={pad(String(breakdown.total), 3, 'right')}</span>
      </div>
    </div>
  );
}
