/**
 * DevConsole - Primary development tool for live data inspection
 *
 * A comprehensive debugging interface with tabbed views:
 * - Query: Live query parsing, filters, and search results
 * - Grooves: Browse and search the groove database
 * - Candidates: Detailed A/B/C inspection with scores
 * - Context: Full state machine context viewer
 */

import { useState, useMemo } from 'react';
import type { AnimalContext } from '../../machine/types';
import type { SearchLogData, GrooveFilter, ScoreBreakdown } from '../../database/types';
import grooveData from '../../data/grooves.json';

// ============================================================================
// TYPES
// ============================================================================

type TabId = 'query' | 'grooves' | 'candidates' | 'context';

interface DevConsoleProps {
  context: AnimalContext;
  currentState: string;
}

interface GrooveRecord {
  id: number;
  name: string;
  packName: string;
  bpm: number;
  timeSig: string;
  powerHand?: string;
  partType?: string;
  genre?: string;
  playStyle?: string;
  intensity?: number;
}

// ============================================================================
// HELPERS
// ============================================================================

function getAllGrooves(): GrooveRecord[] {
  return (grooveData as { grooves: GrooveRecord[] }).grooves;
}

function formatValue(value: unknown): string {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'string') return `"${value}"`;
  if (typeof value === 'object') {
    if (Array.isArray(value)) {
      if (value.length === 0) return '[]';
      if (value.length <= 3) return `[${value.map(v => formatValue(v)).join(', ')}]`;
      return `[${value.length} items]`;
    }
    return JSON.stringify(value, null, 2);
  }
  return String(value);
}

// ============================================================================
// TAB COMPONENTS
// ============================================================================

/**
 * Query Tab - Live query inspection
 */
function QueryTab({ searchLog }: { searchLog: SearchLogData | null }) {
  if (!searchLog) {
    return (
      <div className="console-empty">
        <div className="empty-icon">?</div>
        <div className="empty-text">No search performed yet</div>
        <div className="empty-hint">Make a voice request to see query data</div>
      </div>
    );
  }

  return (
    <div className="console-scroll">
      {/* Query Input */}
      <section className="console-section">
        <h3 className="section-title">Voice Input</h3>
        <div className="query-display">
          <span className="query-label">Raw:</span>
          <span className="query-value">"{searchLog.query}"</span>
        </div>
      </section>

      {/* Parsed Filter */}
      <section className="console-section">
        <h3 className="section-title">Parsed Filter</h3>
        <FilterTable filter={searchLog.filter} />
      </section>

      {/* Results Summary */}
      <section className="console-section">
        <h3 className="section-title">Search Results</h3>
        <div className="results-summary">
          <div className="result-stat">
            <span className="stat-value">{searchLog.resultsCount}</span>
            <span className="stat-label">matches found</span>
          </div>
          <div className="result-stat">
            <span className="stat-value">{searchLog.candidates.length}</span>
            <span className="stat-label">candidates selected</span>
          </div>
        </div>
      </section>

      {/* Quick Candidates Preview */}
      {searchLog.candidates.length > 0 && (
        <section className="console-section">
          <h3 className="section-title">Selected Candidates</h3>
          <table className="data-table compact">
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>BPM</th>
                <th>Score</th>
              </tr>
            </thead>
            <tbody>
              {searchLog.candidates.map((c, i) => (
                <tr key={c.id} className={i === 0 ? 'highlight' : ''}>
                  <td className="cell-id">{['A', 'B', 'C'][i]}</td>
                  <td className="cell-name">{c.name}</td>
                  <td className="cell-num">{c.bpm}</td>
                  <td className="cell-score">{c.score ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}

/**
 * Filter display table
 */
function FilterTable({ filter }: { filter: GrooveFilter }) {
  const fields = [
    { key: 'bpm', label: 'BPM', value: filter.bpm },
    { key: 'bpmTolerance', label: 'BPM Tolerance', value: filter.bpmTolerance },
    { key: 'powerHand', label: 'Power Hand', value: filter.powerHand },
    { key: 'partType', label: 'Part Type', value: filter.partType },
    { key: 'timeSig', label: 'Time Sig', value: filter.timeSig },
    { key: 'genre', label: 'Genre', value: filter.genre },
    { key: 'genreTags', label: 'Genre Tags', value: filter.genreTags?.join(', ') },
    { key: 'playStyle', label: 'Play Style', value: filter.playStyle },
    { key: 'intensityMin', label: 'Intensity Min', value: filter.intensityMin },
    { key: 'intensityMax', label: 'Intensity Max', value: filter.intensityMax },
    { key: 'tags', label: 'Tags', value: filter.tags?.join(', ') },
  ].filter(f => f.value !== undefined && f.value !== null && f.value !== '');

  if (fields.length === 0) {
    return <div className="empty-hint">No filters applied</div>;
  }

  return (
    <table className="data-table filter-table">
      <tbody>
        {fields.map(f => (
          <tr key={f.key}>
            <td className="cell-label">{f.label}</td>
            <td className="cell-value">{String(f.value)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * Grooves Tab - Database browser
 */
function GroovesTab() {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'bpm' | 'pack'>('name');
  const [filterPack, setFilterPack] = useState<string>('');

  const allGrooves = useMemo(() => getAllGrooves(), []);

  const packs = useMemo(() => {
    const packSet = new Set(allGrooves.map(g => g.packName));
    return Array.from(packSet).sort();
  }, [allGrooves]);

  const filteredGrooves = useMemo(() => {
    let result = allGrooves;

    // Text search
    if (search) {
      const searchLower = search.toLowerCase();
      result = result.filter(g =>
        g.name.toLowerCase().includes(searchLower) ||
        g.packName.toLowerCase().includes(searchLower) ||
        g.genre?.toLowerCase().includes(searchLower) ||
        g.partType?.toLowerCase().includes(searchLower)
      );
    }

    // Pack filter
    if (filterPack) {
      result = result.filter(g => g.packName === filterPack);
    }

    // Sort
    result = [...result].sort((a, b) => {
      if (sortBy === 'bpm') return a.bpm - b.bpm;
      if (sortBy === 'pack') return a.packName.localeCompare(b.packName);
      return a.name.localeCompare(b.name);
    });

    return result.slice(0, 100); // Limit for performance
  }, [allGrooves, search, filterPack, sortBy]);

  return (
    <div className="console-scroll">
      {/* Controls */}
      <div className="grooves-controls">
        <input
          type="text"
          className="search-input"
          placeholder="Search grooves..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <select
          className="filter-select"
          value={filterPack}
          onChange={e => setFilterPack(e.target.value)}
        >
          <option value="">All Packs</option>
          {packs.map(p => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
        <select
          className="sort-select"
          value={sortBy}
          onChange={e => setSortBy(e.target.value as 'name' | 'bpm' | 'pack')}
        >
          <option value="name">Sort: Name</option>
          <option value="bpm">Sort: BPM</option>
          <option value="pack">Sort: Pack</option>
        </select>
      </div>

      {/* Stats */}
      <div className="grooves-stats">
        Showing {filteredGrooves.length} of {allGrooves.length} grooves
        {filteredGrooves.length === 100 && ' (limited to 100)'}
      </div>

      {/* Table */}
      <table className="data-table grooves-table">
        <thead>
          <tr>
            <th>ID</th>
            <th>Name</th>
            <th>Pack</th>
            <th>BPM</th>
            <th>Time</th>
            <th>Hand</th>
            <th>Part</th>
          </tr>
        </thead>
        <tbody>
          {filteredGrooves.map(g => (
            <tr key={g.id}>
              <td className="cell-id">{g.id}</td>
              <td className="cell-name" title={g.name}>{g.name}</td>
              <td className="cell-pack">{g.packName}</td>
              <td className="cell-num">{g.bpm}</td>
              <td className="cell-time">{g.timeSig}</td>
              <td className="cell-hand">{g.powerHand || '-'}</td>
              <td className="cell-part">{g.partType || '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Candidates Tab - Detailed A/B/C inspection
 */
function CandidatesTab({ searchLog }: { searchLog: SearchLogData | null }) {
  const [selectedIdx, setSelectedIdx] = useState(0);

  if (!searchLog || searchLog.candidates.length === 0) {
    return (
      <div className="console-empty">
        <div className="empty-icon">A B C</div>
        <div className="empty-text">No candidates selected</div>
        <div className="empty-hint">Search for grooves to see candidates</div>
      </div>
    );
  }

  const candidate = searchLog.candidates[selectedIdx];
  const labels = ['A', 'B', 'C'];

  return (
    <div className="console-scroll">
      {/* Candidate Selector */}
      <div className="candidate-tabs">
        {searchLog.candidates.map((c, i) => (
          <button
            key={c.id}
            className={`candidate-tab ${selectedIdx === i ? 'active' : ''}`}
            onClick={() => setSelectedIdx(i)}
          >
            <span className="tab-letter">{labels[i]}</span>
            <span className="tab-score">{c.score ?? '-'}</span>
          </button>
        ))}
      </div>

      {/* Candidate Details */}
      <section className="console-section">
        <h3 className="section-title">Groove Details</h3>
        <table className="data-table detail-table">
          <tbody>
            <tr><td className="cell-label">ID</td><td>{candidate.id}</td></tr>
            <tr><td className="cell-label">Name</td><td className="cell-value-full">{candidate.name}</td></tr>
            <tr><td className="cell-label">Pack</td><td>{candidate.packName}</td></tr>
            <tr><td className="cell-label">BPM</td><td>{candidate.bpm}</td></tr>
            <tr><td className="cell-label">Power Hand</td><td>{candidate.powerHand || '-'}</td></tr>
            <tr><td className="cell-label">Part Type</td><td>{candidate.partType || '-'}</td></tr>
            <tr><td className="cell-label">Genre</td><td>{candidate.genre || '-'}</td></tr>
            <tr><td className="cell-label">Intensity</td><td>{candidate.intensity ?? '-'}</td></tr>
            <tr><td className="cell-label">Total Score</td><td className="cell-score-big">{candidate.score ?? '-'}</td></tr>
          </tbody>
        </table>
      </section>

      {/* Score Breakdown */}
      {candidate.scoreBreakdown && (
        <section className="console-section">
          <h3 className="section-title">Score Breakdown</h3>
          <ScoreBreakdownTable breakdown={candidate.scoreBreakdown} />
        </section>
      )}
    </div>
  );
}

/**
 * Score breakdown visual table
 */
function ScoreBreakdownTable({ breakdown }: { breakdown: ScoreBreakdown }) {
  const scores = [
    { label: 'BPM Proximity', value: breakdown.bpmProximity, max: 30 },
    { label: 'Part Type Match', value: breakdown.partTypeMatch, max: 20 },
    { label: 'Power Hand Match', value: breakdown.powerHandMatch, max: 25 },
    { label: 'Genre Match', value: breakdown.genreMatch, max: 15 },
    { label: 'Genre Tags', value: breakdown.genreTagsMatch, max: 10 },
    { label: 'Intensity Bonus', value: breakdown.intensityBonus, max: 15 },
    { label: 'Metadata Richness', value: breakdown.metadataRichness, max: 5 },
  ];

  return (
    <div className="score-breakdown-visual">
      {scores.map(s => (
        <div key={s.label} className="score-row">
          <span className="score-label">{s.label}</span>
          <div className="score-bar-container">
            <div
              className="score-bar"
              style={{ width: `${(s.value / s.max) * 100}%` }}
            />
            <span className="score-value">+{s.value}</span>
          </div>
        </div>
      ))}
      <div className="score-row total">
        <span className="score-label">Total</span>
        <span className="score-total">{breakdown.total}</span>
      </div>
    </div>
  );
}

/**
 * Context Tab - Full state machine context
 */
function ContextTab({ context, currentState }: { context: AnimalContext; currentState: string }) {
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());

  const toggleExpand = (key: string) => {
    const next = new Set(expandedKeys);
    if (next.has(key)) {
      next.delete(key);
    } else {
      next.add(key);
    }
    setExpandedKeys(next);
  };

  // Group context keys
  const groups = {
    'Session': ['sessionId', 'requestPrompt', 'tempoBpm', 'sessionTempo'],
    'Voice': ['lastUtterance', 'animalLine'],
    'Candidates': ['candidates', 'auditionIndex', 'barsRemaining', 'auditionBars', 'selectedGroove', 'excludedGrooveIds'],
    'Clarification': ['pendingFilter', 'clarifyingField'],
    'Search': ['searchLog', 'preloadedSearches'],
    'UI': ['unsureCount', 'uiFallbackEnabled', 'narrationPending'],
    'Playback': ['loopBarsPlayed'],
    'Error': ['error'],
  };

  return (
    <div className="console-scroll">
      {/* Current State */}
      <section className="console-section">
        <h3 className="section-title">Current State</h3>
        <div className="state-display-large">{currentState}</div>
      </section>

      {/* Context Groups */}
      {Object.entries(groups).map(([groupName, keys]) => (
        <section key={groupName} className="console-section">
          <h3 className="section-title">{groupName}</h3>
          <table className="data-table context-table">
            <tbody>
              {keys.map(key => {
                const value = (context as unknown as Record<string, unknown>)[key];
                const isComplex = typeof value === 'object' && value !== null;
                const isExpanded = expandedKeys.has(key);

                return (
                  <tr key={key} className={value ? '' : 'empty-value'}>
                    <td className="cell-key">
                      {isComplex && (
                        <button
                          className="expand-btn"
                          onClick={() => toggleExpand(key)}
                        >
                          {isExpanded ? '−' : '+'}
                        </button>
                      )}
                      {key}
                    </td>
                    <td className="cell-context-value">
                      {isComplex ? (
                        isExpanded ? (
                          <pre className="json-display">{JSON.stringify(value, null, 2)}</pre>
                        ) : (
                          <span className="collapsed-hint">
                            {Array.isArray(value) ? `[${value.length} items]` : '{...}'}
                          </span>
                        )
                      ) : (
                        formatValue(value)
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

export function DevConsole({ context, currentState }: DevConsoleProps) {
  const [activeTab, setActiveTab] = useState<TabId>('query');

  const tabs: { id: TabId; label: string; icon: string }[] = [
    { id: 'query', label: 'Query', icon: '?' },
    { id: 'grooves', label: 'Grooves', icon: '#' },
    { id: 'candidates', label: 'Candidates', icon: 'ABC' },
    { id: 'context', label: 'Context', icon: '{}' },
  ];

  return (
    <div className="dev-console">
      {/* Tab Bar */}
      <div className="console-tabs">
        {tabs.map(tab => (
          <button
            key={tab.id}
            className={`console-tab ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            <span className="tab-icon">{tab.icon}</span>
            <span className="tab-label">{tab.label}</span>
          </button>
        ))}
        <div className="console-status">
          <span className="status-dot" data-active={currentState.includes('session')} />
          <span className="status-state">{currentState.split('.').pop()}</span>
        </div>
      </div>

      {/* Tab Content */}
      <div className="console-content">
        {activeTab === 'query' && <QueryTab searchLog={context.searchLog} />}
        {activeTab === 'grooves' && <GroovesTab />}
        {activeTab === 'candidates' && <CandidatesTab searchLog={context.searchLog} />}
        {activeTab === 'context' && <ContextTab context={context} currentState={currentState} />}
      </div>
    </div>
  );
}
