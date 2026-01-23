/**
 * Groove Query Builder
 * Searches and filters grooves based on voice command criteria
 */

import type { GrooveRecord, GrooveFilter, GrooveDatabase } from './types';
import grooveData from '../data/grooves.json';

// Load groove database
const db = grooveData as GrooveDatabase;

/**
 * Search grooves with the given filter criteria
 * Returns top matches sorted by relevance
 */
export function searchGrooves(filter: GrooveFilter, limit: number = 3): GrooveRecord[] {
  const { bpmTolerance = 15 } = filter;

  // Filter grooves
  let results = db.grooves.filter(groove => {
    // Part type filter
    if (filter.partType && groove.partType !== filter.partType) {
      return false;
    }

    // BPM filter with tolerance
    if (filter.bpm !== undefined) {
      const diff = Math.abs(groove.bpm - filter.bpm);
      if (diff > bpmTolerance) {
        return false;
      }
    }

    // Power hand filter (case-insensitive partial match)
    if (filter.powerHand) {
      const filterPH = filter.powerHand.toLowerCase();
      const groovePH = (groove.powerHand || '').toLowerCase();
      if (!groovePH.includes(filterPH) && !filterPH.includes(groovePH)) {
        return false;
      }
    }

    // Time signature filter
    if (filter.timeSig && groove.timeSig !== filter.timeSig) {
      return false;
    }

    // Genre filter (case-insensitive partial match)
    if (filter.genre) {
      const filterGenre = filter.genre.toLowerCase();
      const grooveGenre = (groove.genre || '').toLowerCase();
      if (!grooveGenre.includes(filterGenre) && !filterGenre.includes(grooveGenre)) {
        return false;
      }
    }

    // Intensity range filter
    if (filter.intensityMin !== undefined && (groove.intensity || 0) < filter.intensityMin) {
      return false;
    }
    if (filter.intensityMax !== undefined && (groove.intensity || 100) > filter.intensityMax) {
      return false;
    }

    // Play style filter
    if (filter.playStyle && groove.playStyle !== filter.playStyle) {
      return false;
    }

    // Tags filter (any match)
    if (filter.tags && filter.tags.length > 0) {
      const hasTag = filter.tags.some(tag =>
        groove.tags.some(gt => gt.toLowerCase().includes(tag.toLowerCase()))
      );
      if (!hasTag) {
        return false;
      }
    }

    return true;
  });

  // Score and sort results
  results = results.map(groove => ({
    ...groove,
    _score: scoreGroove(groove, filter),
  }))
  .sort((a, b) => (b as any)._score - (a as any)._score)
  .map(({ _score, ...groove }) => groove as unknown as GrooveRecord);

  return results.slice(0, limit);
}

/**
 * Score a groove based on how well it matches the filter
 * Higher score = better match
 */
function scoreGroove(groove: GrooveRecord, filter: GrooveFilter): number {
  let score = 0;

  // BPM proximity (closer = higher score)
  if (filter.bpm !== undefined) {
    const diff = Math.abs(groove.bpm - filter.bpm);
    score += Math.max(0, 20 - diff); // 20 points for exact match, decreasing
  }

  // Exact part type match
  if (filter.partType && groove.partType === filter.partType) {
    score += 15;
  }

  // Power hand match
  if (filter.powerHand && groove.powerHand) {
    if (groove.powerHand.toLowerCase().includes(filter.powerHand.toLowerCase())) {
      score += 10;
    }
  }

  // Genre match
  if (filter.genre && groove.genre) {
    if (groove.genre.toLowerCase().includes(filter.genre.toLowerCase())) {
      score += 8;
    }
  }

  // Intensity preference (medium intensity slightly preferred)
  if (groove.intensity) {
    if (groove.intensity >= 10 && groove.intensity <= 18) {
      score += 3;
    }
  }

  // Prefer grooves with more tags (richer metadata)
  score += Math.min(groove.tags.length, 5);

  return score;
}

/**
 * Get all unique values for a field (for building UI filters)
 */
export function getUniqueValues(field: keyof GrooveRecord): string[] {
  const values = new Set<string>();

  for (const groove of db.grooves) {
    const value = groove[field];
    if (value && typeof value === 'string') {
      values.add(value);
    }
  }

  return Array.from(values).sort();
}

/**
 * Get BPM range in the database
 */
export function getBpmRange(): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;

  for (const groove of db.grooves) {
    if (groove.bpm < min) min = groove.bpm;
    if (groove.bpm > max) max = groove.bpm;
  }

  return { min, max };
}

/**
 * Get total groove count
 */
export function getTotalGrooves(): number {
  return db.totalGrooves;
}

/**
 * Find grooves by nearest BPM when no exact matches exist
 */
export function findNearestBpm(targetBpm: number, filter: Omit<GrooveFilter, 'bpm' | 'bpmTolerance'>, limit: number = 3): GrooveRecord[] {
  // Search without BPM filter
  const allMatches = searchGrooves({ ...filter, bpm: undefined }, 100);

  // Sort by BPM proximity
  allMatches.sort((a, b) =>
    Math.abs(a.bpm - targetBpm) - Math.abs(b.bpm - targetBpm)
  );

  return allMatches.slice(0, limit);
}
