/**
 * Search Log Panel - Displays search query, filter, and candidates
 */

import type { SearchLogData } from '../../database/types';

interface SearchLogPanelProps {
  searchLog: SearchLogData | null;
}

/**
 * Format filter for display
 */
function formatFilter(filter: SearchLogData['filter']): string {
  const parts: string[] = [];

  if (filter.partType) parts.push(`part: ${filter.partType}`);
  if (filter.bpm) parts.push(`bpm: ${filter.bpm}${filter.bpmTolerance ? `±${filter.bpmTolerance}` : ''}`);
  if (filter.powerHand) parts.push(`power hand: ${filter.powerHand}`);
  if (filter.genre) parts.push(`genre: ${filter.genre}`);
  if (filter.timeSig) parts.push(`time: ${filter.timeSig}`);
  if (filter.playStyle) parts.push(`style: ${filter.playStyle}`);
  if (filter.intensityMin !== undefined || filter.intensityMax !== undefined) {
    const min = filter.intensityMin ?? 0;
    const max = filter.intensityMax ?? 10;
    parts.push(`intensity: ${min}-${max}`);
  }
  if (filter.tags && filter.tags.length > 0) {
    parts.push(`tags: ${filter.tags.join(', ')}`);
  }

  return parts.length > 0 ? parts.join(' | ') : '(no filters)';
}

export function SearchLogPanel({ searchLog }: SearchLogPanelProps) {
  if (!searchLog) {
    return (
      <section className="panel search-log-panel">
        <h2>Search Results</h2>
        <p className="search-empty">No search performed yet</p>
      </section>
    );
  }

  return (
    <section className="panel search-log-panel">
      <h2>Search Results</h2>

      <div className="search-query">
        <span className="search-label">Query:</span>
        <span className="search-value">"{searchLog.query}"</span>
      </div>

      <div className="search-filter">
        <span className="search-label">Filter:</span>
        <span className="search-value filter-value">{formatFilter(searchLog.filter)}</span>
      </div>

      <div className="search-count">
        <span className="search-label">Results:</span>
        <span className="search-value">{searchLog.resultsCount} groove{searchLog.resultsCount !== 1 ? 's' : ''} found</span>
      </div>

      {searchLog.candidates.length > 0 && (
        <div className="search-candidates">
          <h3>Top Candidates</h3>
          <div className="candidate-list">
            {searchLog.candidates.map((c) => (
              <div key={c.id} className="search-candidate">
                <span className="candidate-letter">{c.id}</span>
                <div className="candidate-details">
                  <div className="candidate-name">{c.name}</div>
                  <div className="candidate-meta">
                    {c.packName} | {c.bpm} BPM
                    {c.powerHand && ` | ${c.powerHand}`}
                    {c.genre && ` | ${c.genre}`}
                    {c.intensity && ` | int:${c.intensity}`}
                    {c.partType && ` | ${c.partType}`}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
