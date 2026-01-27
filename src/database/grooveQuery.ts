/**
 * Groove Query Builder
 * Searches and filters grooves based on voice command criteria
 */

import type { GrooveRecord, GrooveFilter, GrooveDatabase } from './types';
import grooveData from '../data/grooves.json';
import { getDisabledPacks } from '../utils/kitStorage';

// Load groove database
const db = grooveData as GrooveDatabase;

/**
 * Get all unique packs from the database
 */
export function getAllPacks(): { packId: string; packName: string; count: number }[] {
  const packMap = new Map<string, { packName: string; count: number }>();

  for (const groove of db.grooves) {
    const existing = packMap.get(groove.packId);
    if (existing) {
      existing.count++;
    } else {
      packMap.set(groove.packId, { packName: groove.packName, count: 1 });
    }
  }

  return Array.from(packMap.entries())
    .map(([packId, info]) => ({ packId, ...info }))
    .sort((a, b) => a.packName.localeCompare(b.packName));
}

/**
 * Search grooves with the given filter criteria
 * Returns top matches sorted by relevance
 */
export function searchGrooves(filter: GrooveFilter, limit: number = 3): GrooveRecord[] {
  const { bpmTolerance = 15 } = filter;

  // Get disabled packs from settings
  const disabledPacks = getDisabledPacks();

  // Filter grooves
  let results = db.grooves.filter(groove => {
    // Pack filter - skip grooves from disabled packs
    if (disabledPacks.includes(groove.packId)) {
      return false;
    }

    // Exclude fills unless specifically requested
    // Fills are transitional and don't loop well for jamming
    if (groove.partType === 'fill' && filter.partType !== 'fill') {
      return false;
    }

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
    // Skip if genreTags are specified (use flexible tag matching instead)
    if (filter.genre && !filter.genreTags?.length) {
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

    // Genre tags filter (any match passes)
    if (filter.genreTags && filter.genreTags.length > 0) {
      const grooveTags = groove.genreTags || [];
      const hasMatch = filter.genreTags.some(tag =>
        grooveTags.some(gt => gt.toLowerCase().includes(tag.toLowerCase()))
      );
      if (!hasMatch) {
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
  return scoreGrooveWithBreakdown(groove, filter).total;
}

/**
 * Score a groove and return detailed breakdown of how the score was calculated
 * Useful for debugging UI to show why certain grooves ranked higher
 */
export function scoreGrooveWithBreakdown(groove: GrooveRecord, filter: GrooveFilter): import('./types').ScoreBreakdown {
  const breakdown: import('./types').ScoreBreakdown = {
    total: 0,
    bpmProximity: 0,
    partTypeMatch: 0,
    powerHandMatch: 0,
    genreMatch: 0,
    genreTagsMatch: 0,
    intensityBonus: 0,
    metadataRichness: 0,
  };

  // BPM proximity (closer = higher score)
  if (filter.bpm !== undefined) {
    const diff = Math.abs(groove.bpm - filter.bpm);
    breakdown.bpmProximity = Math.max(0, 20 - diff); // 20 points for exact match, decreasing
  }

  // Exact part type match
  if (filter.partType && groove.partType === filter.partType) {
    breakdown.partTypeMatch = 15;
  }

  // Power hand match
  if (filter.powerHand && groove.powerHand) {
    if (groove.powerHand.toLowerCase().includes(filter.powerHand.toLowerCase())) {
      breakdown.powerHandMatch = 10;
    }
  }

  // Genre match
  if (filter.genre && groove.genre) {
    if (groove.genre.toLowerCase().includes(filter.genre.toLowerCase())) {
      breakdown.genreMatch = 8;
    }
  }

  // Genre tags match (bonus for each matching tag)
  if (filter.genreTags && filter.genreTags.length > 0 && groove.genreTags) {
    const matches = filter.genreTags.filter(tag =>
      groove.genreTags!.some(gt => gt.toLowerCase().includes(tag.toLowerCase()))
    );
    breakdown.genreTagsMatch = matches.length * 5; // +5 per matching tag
  }

  // Intensity preference (medium intensity slightly preferred)
  if (groove.intensity) {
    if (groove.intensity >= 10 && groove.intensity <= 18) {
      breakdown.intensityBonus = 3;
    }
  }

  // Prefer grooves with more tags (richer metadata)
  breakdown.metadataRichness = Math.min(groove.tags.length, 5);

  // Calculate total
  breakdown.total = breakdown.bpmProximity +
                    breakdown.partTypeMatch +
                    breakdown.powerHandMatch +
                    breakdown.genreMatch +
                    breakdown.genreTagsMatch +
                    breakdown.intensityBonus +
                    breakdown.metadataRichness;

  return breakdown;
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

/**
 * Extract parent folder from localPath
 * e.g., "/Users/.../02_@PACK/210@FAMILY/file.mid" -> "210@FAMILY"
 */
export function getParentFolder(localPath: string): string {
  const parts = localPath.split('/');
  // Parent folder is second-to-last element (last is filename)
  return parts.length >= 2 ? parts[parts.length - 2] : '';
}

/**
 * Search grooves with unique parent folders constraint
 * Used for initial session queries to ensure variety across groove packs/families
 *
 * This function ensures that the returned results come from different parent folders,
 * providing more variety in the audition experience. The first matching groove from
 * each unique folder is selected, prioritized by score.
 *
 * @param filter - Search filter criteria
 * @param limit - Maximum number of results (default 3)
 * @returns Grooves from unique parent folders, sorted by relevance
 */
export function searchGroovesWithUniqueParents(filter: GrooveFilter, limit: number = 3): GrooveRecord[] {
  const { bpmTolerance = 15 } = filter;

  // Get disabled packs from settings
  const disabledPacks = getDisabledPacks();

  // Filter grooves (same logic as searchGrooves)
  let results = db.grooves.filter(groove => {
    // Pack filter - skip grooves from disabled packs
    if (disabledPacks.includes(groove.packId)) {
      return false;
    }

    // Exclude fills unless specifically requested
    if (groove.partType === 'fill' && filter.partType !== 'fill') {
      return false;
    }

    if (filter.partType && groove.partType !== filter.partType) {
      return false;
    }

    if (filter.bpm !== undefined) {
      const diff = Math.abs(groove.bpm - filter.bpm);
      if (diff > bpmTolerance) {
        return false;
      }
    }

    if (filter.powerHand) {
      const filterPH = filter.powerHand.toLowerCase();
      const groovePH = (groove.powerHand || '').toLowerCase();
      if (!groovePH.includes(filterPH) && !filterPH.includes(groovePH)) {
        return false;
      }
    }

    if (filter.timeSig && groove.timeSig !== filter.timeSig) {
      return false;
    }

    // Skip genre filter if genreTags are specified (use flexible tag matching instead)
    if (filter.genre && !filter.genreTags?.length) {
      const filterGenre = filter.genre.toLowerCase();
      const grooveGenre = (groove.genre || '').toLowerCase();
      if (!grooveGenre.includes(filterGenre) && !filterGenre.includes(grooveGenre)) {
        return false;
      }
    }

    if (filter.intensityMin !== undefined && (groove.intensity || 0) < filter.intensityMin) {
      return false;
    }
    if (filter.intensityMax !== undefined && (groove.intensity || 100) > filter.intensityMax) {
      return false;
    }

    if (filter.playStyle && groove.playStyle !== filter.playStyle) {
      return false;
    }

    if (filter.tags && filter.tags.length > 0) {
      const hasTag = filter.tags.some(tag =>
        groove.tags.some(gt => gt.toLowerCase().includes(tag.toLowerCase()))
      );
      if (!hasTag) {
        return false;
      }
    }

    // Genre tags filter (any match passes)
    if (filter.genreTags && filter.genreTags.length > 0) {
      const grooveTags = groove.genreTags || [];
      const hasMatch = filter.genreTags.some(tag =>
        grooveTags.some(gt => gt.toLowerCase().includes(tag.toLowerCase()))
      );
      if (!hasMatch) {
        return false;
      }
    }

    return true;
  });

  // Score and sort all matching results
  const scoredResults = results
    .map(groove => ({
      groove,
      score: scoreGroove(groove, filter),
      parentFolder: getParentFolder(groove.localPath),
    }))
    .sort((a, b) => b.score - a.score);

  // Select grooves with unique parent folders
  const selectedGrooves: GrooveRecord[] = [];
  const usedParentFolders = new Set<string>();

  for (const { groove, parentFolder } of scoredResults) {
    if (!usedParentFolders.has(parentFolder)) {
      selectedGrooves.push(groove);
      usedParentFolders.add(parentFolder);

      if (selectedGrooves.length >= limit) {
        break;
      }
    }
  }

  // If we couldn't find enough unique parent folders, fall back to regular results
  // to ensure we return the requested number of results when possible
  if (selectedGrooves.length < limit && scoredResults.length > selectedGrooves.length) {
    for (const { groove } of scoredResults) {
      if (!selectedGrooves.some(g => g.id === groove.id)) {
        selectedGrooves.push(groove);
        if (selectedGrooves.length >= limit) {
          break;
        }
      }
    }
  }

  return selectedGrooves;
}
