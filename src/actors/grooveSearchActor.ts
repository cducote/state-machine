/**
 * Groove Search Actor - Real database groove candidate selection
 *
 * This actor handles searching/filtering grooves based on user prompts.
 * Uses the EZdrummer groove database extracted to JSON.
 *
 * The actor is deterministic - no LLM involvement.
 */

import { fromPromise } from 'xstate';
import type { Candidate } from '../machine/types';
import { delay } from '../util/time';
import { searchGrooves, searchGroovesWithUniqueParents, findNearestBpm, scoreGrooveWithBreakdown } from '../database/grooveQuery';
import { parseVoiceCommand, formatFilter, applyDefaults } from '../database/grooveParser';
import type { GrooveRecord, SearchLogData, SearchCandidate, GrooveFilter } from '../database/types';

// ============================================================================
// CONFIGURATION
// ============================================================================

/** Simulated search delay in ms (for UX consistency) */
export const SEARCH_DELAY_MS = 300;

/** Default BPM tolerance for searches */
export const DEFAULT_BPM_TOLERANCE = 15;

// ============================================================================
// SEARCH LOGIC
// ============================================================================

interface SearchInput {
  prompt: string;
  tempoBpm?: number;
  excludeIds?: number[];
}

/** Result from groove search actor */
export interface GrooveSearchResult {
  candidates: Candidate[];
  searchLog: SearchLogData;
}

/**
 * Convert a GrooveRecord to a Candidate for the UI
 */
function grooveToCandidate(groove: GrooveRecord, id: 'A' | 'B' | 'C'): Candidate {
  // Build a rich description
  const parts: string[] = [];

  if (groove.genre) parts.push(groove.genre);
  if (groove.powerHand) parts.push(`${groove.powerHand}`);
  parts.push(`${groove.bpm} BPM`);
  if (groove.intensity) parts.push(`intensity ${groove.intensity}`);

  return {
    id,
    title: `${groove.name} (${groove.packName})`,
    description: parts.join(' • '),
    // Include path and BPM for Logic Pro integration
    localPath: groove.localPath,
    bpm: groove.bpm,
    recordId: groove.id,
    // Include pack info for note remapping
    packId: groove.packId,
    packName: groove.packName,
  };
}

/**
 * Convert a GrooveRecord to a SearchCandidate for the search log
 * Includes score and breakdown when filter is provided
 */
function grooveToSearchCandidate(groove: GrooveRecord, id: 'A' | 'B' | 'C', filter?: GrooveFilter): SearchCandidate {
  const candidate: SearchCandidate = {
    id,
    name: groove.name,
    packName: groove.packName,
    bpm: groove.bpm,
    powerHand: groove.powerHand,
    genre: groove.genre,
    intensity: groove.intensity,
    partType: groove.partType,
  };

  // Add score breakdown if filter is provided
  if (filter) {
    const breakdown = scoreGrooveWithBreakdown(groove, filter);
    candidate.score = breakdown.total;
    candidate.scoreBreakdown = breakdown;
  }

  return candidate;
}

/**
 * Parse prompt for style keywords (legacy support)
 */
function extractKeywords(prompt: string): string[] {
  const normalized = prompt.toLowerCase();
  const keywords: string[] = [];

  // Style keywords
  const styleWords = ['rock', 'jazz', 'funk', 'metal', 'chill', 'driving', 'swing', 'blast'];
  for (const word of styleWords) {
    if (normalized.includes(word)) {
      keywords.push(word);
    }
  }

  // Energy keywords
  if (normalized.includes('chill') || normalized.includes('laid-back') || normalized.includes('soft')) {
    keywords.push('low-energy');
  }
  if (normalized.includes('driving') || normalized.includes('energetic') || normalized.includes('fast')) {
    keywords.push('high-energy');
  }

  return keywords;
}

// ============================================================================
// GROOVE SEARCH ACTOR
// ============================================================================

/**
 * Groove search actor - finds candidate grooves based on user prompt
 */
export const grooveSearchActor = fromPromise(async ({ input }: { input: SearchInput }) => {
  const { prompt, tempoBpm, excludeIds = [] } = input;

  console.log('[GrooveSearchActor] Searching for:', prompt);
  console.log('[GrooveSearchActor] Excluding IDs:', excludeIds);

  // Brief delay for UX
  await delay(SEARCH_DELAY_MS);

  // Parse the voice command into filter criteria
  let filter = parseVoiceCommand(prompt);

  // Apply defaults (partType: 'verse', genre: 'Pop/Rock/Country')
  filter = applyDefaults(filter);

  // If tempoBpm was provided separately, use it
  if (tempoBpm && !filter.bpm) {
    filter.bpm = tempoBpm;
  }

  // Set default BPM tolerance
  if (!filter.bpmTolerance) {
    filter.bpmTolerance = DEFAULT_BPM_TOLERANCE;
  }

  console.log('[GrooveSearchActor] Parsed filter:', formatFilter(filter));

  // Helper to filter out excluded IDs
  const filterExcluded = (grooves: GrooveRecord[]) =>
    grooves.filter(g => !excludeIds.includes(g.id));

  // Search for matching grooves with unique parent folders
  // This ensures variety by selecting grooves from different packs/families
  // Request more results to account for exclusions
  let results = filterExcluded(searchGroovesWithUniqueParents(filter, 10)).slice(0, 3);

  // If no results, try with relaxed BPM tolerance
  if (results.length < 3 && filter.bpm) {
    console.log('[GrooveSearchActor] Not enough results, trying nearest BPM...');
    const { bpm, bpmTolerance, ...otherFilters } = filter;
    results = filterExcluded(findNearestBpm(bpm!, otherFilters, 10)).slice(0, 3);
  }

  // If still no results, try without part type filter
  if (results.length < 3 && filter.partType) {
    console.log('[GrooveSearchActor] Not enough results, removing part type filter...');
    const { partType, ...otherFilters } = filter;
    results = filterExcluded(searchGrooves(otherFilters, 10)).slice(0, 3);
  }

  // If still no results, return some default grooves
  if (results.length < 3) {
    console.log('[GrooveSearchActor] Not enough results, using defaults...');
    results = filterExcluded(searchGrooves({}, 10)).slice(0, 3);
  }

  // Map to Candidate format with A/B/C IDs
  const candidateIds: ('A' | 'B' | 'C')[] = ['A', 'B', 'C'];
  const candidates: Candidate[] = results.map((groove, index) =>
    grooveToCandidate(groove, candidateIds[index])
  );

  // Create search log candidates from actual results (with score breakdowns)
  const searchCandidates: SearchCandidate[] = results.map((groove, index) =>
    grooveToSearchCandidate(groove, candidateIds[index], filter)
  );

  // Ensure we always return 3 candidates (pad with defaults if needed)
  while (candidates.length < 3) {
    const index = candidates.length;
    candidates.push({
      id: candidateIds[index],
      title: `Default Groove ${candidateIds[index]}`,
      description: 'A basic groove',
    });
  }

  // Build search log
  const searchLog: SearchLogData = {
    timestamp: new Date(),
    query: prompt,
    filter,
    resultsCount: results.length,
    candidates: searchCandidates,
  };

  console.log('[GrooveSearchActor] Found candidates:', candidates.map(c => c.title));

  // Return both candidates and searchLog
  return { candidates, searchLog } as GrooveSearchResult;
});

// ============================================================================
// EXPORTS
// ============================================================================

export { extractKeywords, parseVoiceCommand };
