/**
 * Groove Search Actor - Deterministic groove candidate selection
 * 
 * This actor handles searching/filtering grooves based on user prompts.
 * Currently uses a mock implementation with hardcoded candidates.
 * 
 * In the future, this could:
 * - Query a local SQLite database
 * - Use vector similarity search
 * - Filter by tempo, style, tags
 * 
 * The actor is deterministic - no LLM involvement.
 */

import { fromPromise } from 'xstate';
import type { Candidate } from '../machine/types';
import { delay } from '../util/time';

// ============================================================================
// CONFIGURATION
// ============================================================================

/** Simulated search delay in ms */
export const SEARCH_DELAY_MS = 800;

// ============================================================================
// MOCK GROOVE DATABASE
// ============================================================================

interface GrooveRecord {
  id: string;
  title: string;
  description: string;
  style: string[];
  tempoRange: [number, number];
  energy: 'low' | 'medium' | 'high';
}

const MOCK_GROOVES: GrooveRecord[] = [
  {
    id: 'chill-rock-01',
    title: 'Chill Rock A',
    description: 'Laid-back groove with soft ride',
    style: ['rock', 'chill', 'laid-back'],
    tempoRange: [90, 120],
    energy: 'low',
  },
  {
    id: 'driving-rock-01',
    title: 'Driving Rock B',
    description: 'More energy, steady eighth notes',
    style: ['rock', 'driving', 'energetic'],
    tempoRange: [100, 140],
    energy: 'medium',
  },
  {
    id: 'funky-rock-01',
    title: 'Funky Rock C',
    description: 'Syncopated feel with ghost notes',
    style: ['rock', 'funk', 'syncopated'],
    tempoRange: [95, 125],
    energy: 'medium',
  },
  {
    id: 'jazz-swing-01',
    title: 'Jazz Swing A',
    description: 'Classic swing feel',
    style: ['jazz', 'swing', 'classic'],
    tempoRange: [120, 180],
    energy: 'medium',
  },
  {
    id: 'funk-pocket-01',
    title: 'Funk Pocket B',
    description: 'Deep pocket groove',
    style: ['funk', 'pocket', 'groovy'],
    tempoRange: [85, 110],
    energy: 'medium',
  },
  {
    id: 'metal-blast-01',
    title: 'Metal Blast C',
    description: 'Fast double bass pattern',
    style: ['metal', 'blast', 'fast'],
    tempoRange: [160, 220],
    energy: 'high',
  },
];

// ============================================================================
// SEARCH LOGIC
// ============================================================================

interface SearchInput {
  prompt: string;
  tempoBpm?: number;
}

/**
 * Parse prompt for style keywords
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

/**
 * Score a groove against search criteria
 */
function scoreGroove(groove: GrooveRecord, keywords: string[], tempoBpm?: number): number {
  let score = 0;
  
  // Style match
  for (const keyword of keywords) {
    if (groove.style.some(s => s.includes(keyword))) {
      score += 10;
    }
  }
  
  // Energy match
  if (keywords.includes('low-energy') && groove.energy === 'low') score += 5;
  if (keywords.includes('high-energy') && groove.energy === 'high') score += 5;
  
  // Tempo match
  if (tempoBpm) {
    const [min, max] = groove.tempoRange;
    if (tempoBpm >= min && tempoBpm <= max) {
      score += 8;
    } else if (tempoBpm >= min - 20 && tempoBpm <= max + 20) {
      score += 3;
    }
  }
  
  return score;
}

/**
 * Search for grooves matching the prompt
 */
function searchGrooves(prompt: string, tempoBpm?: number): GrooveRecord[] {
  const keywords = extractKeywords(prompt);
  
  // Score all grooves
  const scored = MOCK_GROOVES.map(groove => ({
    groove,
    score: scoreGroove(groove, keywords, tempoBpm),
  }));
  
  // Sort by score descending
  scored.sort((a, b) => b.score - a.score);
  
  // Return top 3
  return scored.slice(0, 3).map(s => s.groove);
}

// ============================================================================
// GROOVE SEARCH ACTOR
// ============================================================================

/**
 * Groove search actor - finds candidate grooves based on user prompt
 */
export const grooveSearchActor = fromPromise(async ({ input }: { input: SearchInput }) => {
  console.log('[GrooveSearchActor] Searching for:', input.prompt);
  
  // Simulate network/database delay
  await delay(SEARCH_DELAY_MS);
  
  // Search for matching grooves
  const results = searchGrooves(input.prompt, input.tempoBpm);
  
  // Map to Candidate format with A/B/C IDs
  const candidates: Candidate[] = results.map((groove, index) => ({
    id: (['A', 'B', 'C'] as const)[index],
    title: groove.title,
    description: groove.description,
  }));
  
  // Ensure we always return 3 candidates (pad with defaults if needed)
  while (candidates.length < 3) {
    const index = candidates.length;
    candidates.push({
      id: (['A', 'B', 'C'] as const)[index],
      title: `Default Groove ${(['A', 'B', 'C'] as const)[index]}`,
      description: 'A basic groove',
    });
  }
  
  console.log('[GrooveSearchActor] Found candidates:', candidates);
  return candidates;
});

// ============================================================================
// EXPORTS
// ============================================================================

export { searchGrooves, extractKeywords };
