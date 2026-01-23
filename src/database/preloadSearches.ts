/**
 * Preload Search Results
 *
 * Pre-computes search results for common follow-up actions during audition:
 * - "more options" - same criteria but exclude current candidates
 * - "BPM up" - same criteria but +10 BPM
 * - "BPM down" - same criteria but -10 BPM
 *
 * This allows instant response when the user makes these requests.
 */

import type { GrooveFilter, SearchLogData, SearchCandidate, GrooveRecord } from './types';
import type { PreloadedSearch, PreloadedSearches, Candidate } from '../machine/types';
import { searchGrooves } from './grooveQuery';

// ============================================================================
// HELPERS
// ============================================================================

/**
 * Convert a GrooveRecord to a Candidate for the UI
 */
function grooveToCandidate(groove: GrooveRecord, id: 'A' | 'B' | 'C'): Candidate {
  const parts: string[] = [];

  if (groove.genre) parts.push(groove.genre);
  if (groove.powerHand) parts.push(`${groove.powerHand}`);
  parts.push(`${groove.bpm} BPM`);
  if (groove.intensity) parts.push(`intensity ${groove.intensity}`);

  return {
    id,
    title: `${groove.name} (${groove.packName})`,
    description: parts.join(' • '),
  };
}

/**
 * Convert a GrooveRecord to a SearchCandidate for the search log
 */
function grooveToSearchCandidate(groove: GrooveRecord, id: 'A' | 'B' | 'C'): SearchCandidate {
  return {
    id,
    name: groove.name,
    packName: groove.packName,
    bpm: groove.bpm,
    powerHand: groove.powerHand,
    genre: groove.genre,
    intensity: groove.intensity,
    partType: groove.partType,
  };
}

/**
 * Run a search and build PreloadedSearch result
 */
function runSearch(filter: GrooveFilter, queryDescription: string): PreloadedSearch {
  const candidateIds: ('A' | 'B' | 'C')[] = ['A', 'B', 'C'];
  const results = searchGrooves(filter, 3);

  const candidates: Candidate[] = results.map((groove, index) =>
    grooveToCandidate(groove, candidateIds[index])
  );

  const searchCandidates: SearchCandidate[] = results.map((groove, index) =>
    grooveToSearchCandidate(groove, candidateIds[index])
  );

  // Pad with defaults if needed
  while (candidates.length < 3) {
    const index = candidates.length;
    candidates.push({
      id: candidateIds[index],
      title: `Default Groove ${candidateIds[index]}`,
      description: 'A basic groove',
    });
  }

  const searchLog: SearchLogData = {
    timestamp: new Date(),
    query: queryDescription,
    filter,
    resultsCount: results.length,
    candidates: searchCandidates,
  };

  return { candidates, searchLog };
}

// ============================================================================
// MAIN PRELOAD FUNCTION
// ============================================================================

/**
 * Preload search results for common follow-up actions
 *
 * @param currentFilter - The filter used for the current search
 * @param requestPrompt - The original request prompt
 * @returns PreloadedSearches with results for moreOptions, bpmUp, bpmDown
 */
export function preloadSearchResults(
  currentFilter: GrooveFilter | null | undefined,
  requestPrompt: string | null
): PreloadedSearches {
  const baseFilter = currentFilter || {};
  const baseBpm = baseFilter.bpm || 120;
  const basePrompt = requestPrompt || '';

  console.log('[Preload] Starting preload for filter:', baseFilter);

  // 1. More options - same filter (will get different random results from tie-breaker)
  const moreOptionsFilter: GrooveFilter = {
    ...baseFilter,
    // In a real implementation, we'd exclude current candidates by ID
    // For now, we just run the same search which may return different results
  };
  const moreOptions = runSearch(moreOptionsFilter, `${basePrompt} (more options)`);
  console.log('[Preload] moreOptions ready:', moreOptions.candidates.length, 'candidates');

  // 2. BPM up - increase BPM by 10
  const bpmUpFilter: GrooveFilter = {
    ...baseFilter,
    bpm: Math.min(220, baseBpm + 10),
  };
  const bpmUp = runSearch(bpmUpFilter, `${basePrompt} at ${bpmUpFilter.bpm} BPM`);
  console.log('[Preload] bpmUp ready:', bpmUp.candidates.length, 'candidates at', bpmUpFilter.bpm, 'BPM');

  // 3. BPM down - decrease BPM by 10
  const bpmDownFilter: GrooveFilter = {
    ...baseFilter,
    bpm: Math.max(60, baseBpm - 10),
  };
  const bpmDown = runSearch(bpmDownFilter, `${basePrompt} at ${bpmDownFilter.bpm} BPM`);
  console.log('[Preload] bpmDown ready:', bpmDown.candidates.length, 'candidates at', bpmDownFilter.bpm, 'BPM');

  return {
    moreOptions,
    bpmUp,
    bpmDown,
  };
}

/**
 * Check if preloaded results exist and are valid
 */
export function hasValidPreload(preloadedSearches: PreloadedSearches | null): boolean {
  if (!preloadedSearches) return false;
  return !!(
    preloadedSearches.moreOptions?.candidates?.length &&
    preloadedSearches.bpmUp?.candidates?.length &&
    preloadedSearches.bpmDown?.candidates?.length
  );
}
