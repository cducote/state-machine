/**
 * EZdrummer Groove Database Types
 * Types for the groove database used by Animal AI
 */

/** A single groove record from the database */
export interface GrooveRecord {
  id: number;
  name: string;
  packId: string;
  packName: string;
  familyName: string;
  filename: string;
  localPath: string;
  bpm: number;
  timeSig: string;
  bars: number;
  intensity: number | null;
  powerHand: string | null;
  partType: string;
  genre: string | null;
  playStyle: string | null;
  tags: string[];
}

/** Filter criteria for groove search */
export interface GrooveFilter {
  partType?: string;
  bpm?: number;
  bpmTolerance?: number;
  powerHand?: string;
  timeSig?: string;
  genre?: string;
  intensityMin?: number;
  intensityMax?: number;
  tags?: string[];
  playStyle?: string;
}

/** JSON file structure */
export interface GrooveDatabase {
  version: string;
  totalGrooves: number;
  grooves: GrooveRecord[];
}

/** Power hand canonical values */
export const POWER_HANDS = [
  'Hi-Hat Closed',
  'Hi-Hat Open',
  'Ride',
  'Ride Crash',
  'Kick',
  'Snare',
  'Toms',
  'Crash',
  'China',
  'Splash',
  'Sidestick',
] as const;

export type PowerHand = typeof POWER_HANDS[number];

/** Part type canonical values */
export const PART_TYPES = [
  'verse',
  'chorus',
  'bridge',
  'fill',
  'intro',
  'outro',
  'ending',
  'beat',
  'breakdown',
  'drop',
  'theme',
  'solo',
] as const;

export type PartType = typeof PART_TYPES[number];

/** Genre canonical values */
export const GENRES = [
  'Funk',
  'Blues',
  'Rock',
  'Metal',
  'Jazz',
  'Latin',
  'Pop/Rock/Country',
  'Soul',
  'Gospel',
  'Electronic',
] as const;

export type Genre = typeof GENRES[number];

/** Play style canonical values */
export const PLAY_STYLES = [
  'Straight',
  'Swing',
  'Shuffle',
  'Trainbeat',
] as const;

export type PlayStyle = typeof PLAY_STYLES[number];

// ============================================================================
// SEARCH LOG TYPES
// ============================================================================

/** A candidate in the search results for display */
export interface SearchCandidate {
  id: 'A' | 'B' | 'C';
  name: string;
  packName: string;
  bpm: number;
  powerHand: string | null;
  genre: string | null;
  intensity: number | null;
  partType: string;
}

/** Search log data for debugging/display */
export interface SearchLogData {
  timestamp: Date;
  query: string;
  filter: GrooveFilter;
  resultsCount: number;
  candidates: SearchCandidate[];
}
