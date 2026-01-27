/**
 * Groove Voice Parser
 * Extracts groove filter criteria from natural language voice commands
 */

import type { GrooveFilter } from './types';

/**
 * Voice command patterns for extracting groove criteria
 */
const PATTERNS = {
  // Part type extraction
  PART_TYPE: /\b(verse|chorus|bridge|fill|intro|outro|ending|pre[- ]?chorus|breakdown|drop|theme|solo|beat)\b/i,

  // Power hand extraction
  POWER_HAND: /\b(hi[- ]?hat|hats?|ride|kick|snare|tom|toms|crash|china|splash|sidestick|floor[- ]?tom|bass[- ]?drum)\b/i,

  // BPM extraction - multiple patterns
  BPM_EXPLICIT: /(\d{2,3})\s*bpm/i,
  BPM_AT: /at\s*(\d{2,3})\b/i,
  BPM_AROUND: /around\s*(\d{2,3})\b/i,

  // Time signature extraction (supports /, :, and space formats)
  TIME_SIG: /\b(\d[\/:](?:\d{1,2}))\b/,
  TIME_SIG_SPACE: /\b(\d)\s+(\d{1,2})\b/, // "3 4" spoken format
  TIME_SIG_WORDS: /\b(four[- ]?four|three[- ]?four|six[- ]?eight|twelve[- ]?eight|five[- ]?four|seven[- ]?eight)\b/i,

  // Genre extraction (includes sub-genres)
  GENRE: /\b(rock|jazz|funk|funky|metal|metalcore|pop|blues|bluesy|latin|country|soul|gospel|electronic|edm|punk|pop[- ]?punk|emo|hardcore|post[- ]?hardcore|screamo|nu[- ]?metal)\b/i,

  // Play style extraction
  PLAY_STYLE: /\b(straight|swing|swung|shuffle|trainbeat)\b/i,

  // Intensity extraction
  INTENSITY_HIGH: /\b(high[- ]?energy|energetic|intense|heavy|hard|aggressive|driving)\b/i,
  INTENSITY_LOW: /\b(low[- ]?energy|chill|mellow|soft|gentle|laid[- ]?back|relaxed)\b/i,
  INTENSITY_MEDIUM: /\b(medium|moderate|normal)\b/i,
};

/**
 * Alias mappings for voice variations
 */
const ALIASES: Record<string, Record<string, string>> = {
  powerHand: {
    'hats': 'Hi-Hat Closed',
    'hat': 'Hi-Hat Closed',
    'hi-hat': 'Hi-Hat Closed',
    'hihat': 'Hi-Hat Closed',
    'high hat': 'Hi-Hat Closed',
    'hi hat': 'Hi-Hat Closed',
    'ride': 'Ride',
    'kick': 'Kick',
    'bass drum': 'Kick',
    'snare': 'Snare',
    'tom': 'Toms',
    'toms': 'Toms',
    'floor tom': 'Toms',
    'crash': 'Crash',
    'china': 'China',
    'splash': 'Splash',
    'sidestick': 'Sidestick',
  },
  partType: {
    'verse': 'verse',
    'verses': 'verse',
    'chorus': 'chorus',
    'hook': 'chorus',
    'bridge': 'bridge',
    'middle eight': 'bridge',
    'fill': 'fill',
    'fills': 'fill',
    'drum fill': 'fill',
    'intro': 'intro',
    'introduction': 'intro',
    'outro': 'outro',
    'ending': 'ending',
    'pre-chorus': 'chorus', // Map to chorus for now
    'pre chorus': 'chorus',
    'breakdown': 'breakdown',
    'break': 'breakdown',
    'drop': 'drop',
    'theme': 'theme',
    'solo': 'solo',
    'beat': 'beat',
  },
  genre: {
    'rock': 'Rock',
    'jazz': 'Jazz',
    'jazzy': 'Jazz',
    'funk': 'Funk',
    'funky': 'Funk',
    'metal': 'Metal',
    'heavy': 'Metal',
    'pop': 'Pop/Rock/Country',
    'country': 'Pop/Rock/Country',
    'blues': 'Blues',
    'bluesy': 'Blues',
    'latin': 'Latin',
    'soul': 'Soul',
    'gospel': 'Gospel',
    'electronic': 'Electronic',
    'edm': 'Electronic',
    // Sub-genres (map to primary for backwards compatibility)
    'punk': 'Rock',
    'pop punk': 'Rock',
    'pop-punk': 'Rock',
    'poppunk': 'Rock',
    'metalcore': 'Metal',
    'metal core': 'Metal',
    'emo': 'Rock',
    'hardcore': 'Metal',
    'post hardcore': 'Metal',
    'post-hardcore': 'Metal',
    'screamo': 'Metal',
    'nu metal': 'Metal',
    'nu-metal': 'Metal',
    'numetal': 'Metal',
  },
  playStyle: {
    'straight': 'Straight',
    'swing': 'Swing',
    'swung': 'Swing',
    'shuffle': 'Shuffle',
    'trainbeat': 'Trainbeat',
    'train beat': 'Trainbeat',
  },
  timeSig: {
    'four four': '4/4',
    'four-four': '4/4',
    'three four': '3/4',
    'three-four': '3/4',
    'five four': '5/4',
    'five-four': '5/4',
    'six eight': '6/8',
    'six-eight': '6/8',
    'seven eight': '7/8',
    'seven-eight': '7/8',
    'twelve eight': '12/8',
    'twelve-eight': '12/8',
  },
};

/**
 * Genre tag aliases - maps spoken words to canonical genre tags
 * Used for flexible sub-genre matching via genreTags array
 */
const GENRE_TAG_ALIASES: Record<string, string[]> = {
  'punk': ['punk'],
  'pop punk': ['punk', 'pop punk'],
  'pop-punk': ['punk', 'pop punk'],
  'poppunk': ['punk', 'pop punk'],
  'metalcore': ['metal', 'metalcore'],
  'metal core': ['metal', 'metalcore'],
  'emo': ['emo', 'punk'],
  'hardcore': ['hardcore', 'metal'],
  'post hardcore': ['post-hardcore', 'hardcore', 'metal'],
  'post-hardcore': ['post-hardcore', 'hardcore', 'metal'],
  'screamo': ['screamo', 'hardcore', 'metal'],
  'nu metal': ['nu-metal', 'metal'],
  'nu-metal': ['nu-metal', 'metal'],
  'numetal': ['nu-metal', 'metal'],
  'rock': ['rock'],
  'metal': ['metal'],
  'jazz': ['jazz'],
  'funk': ['funk'],
  'funky': ['funk'],
  'blues': ['blues'],
  'latin': ['latin'],
  'pop': ['pop'],
  'country': ['country'],
  'soul': ['soul'],
  'gospel': ['gospel'],
  'electronic': ['electronic'],
  'edm': ['electronic', 'edm'],
};

/**
 * Extract genre tags from text for flexible sub-genre matching
 */
export function extractGenreTags(text: string): string[] {
  const normalized = text.toLowerCase();
  const tags = new Set<string>();

  // Check for each alias (sorted by length to match longer phrases first)
  const sortedAliases = Object.keys(GENRE_TAG_ALIASES).sort((a, b) => b.length - a.length);

  for (const alias of sortedAliases) {
    if (normalized.includes(alias)) {
      for (const tag of GENRE_TAG_ALIASES[alias]) {
        tags.add(tag);
      }
    }
  }

  return Array.from(tags);
}

/**
 * Parse a voice command into groove filter criteria
 */
export function parseVoiceCommand(text: string): GrooveFilter {
  const filter: GrooveFilter = {};
  const normalized = text.toLowerCase().trim();

  // Extract part type
  const partMatch = normalized.match(PATTERNS.PART_TYPE);
  if (partMatch) {
    const raw = partMatch[1].toLowerCase().replace(/[- ]/g, ' ').trim();
    filter.partType = ALIASES.partType[raw] || raw;
  }

  // Extract power hand
  const powerMatch = normalized.match(PATTERNS.POWER_HAND);
  if (powerMatch) {
    const raw = powerMatch[1].toLowerCase().replace(/[- ]/g, ' ').trim();
    filter.powerHand = ALIASES.powerHand[raw] || raw;
  }

  // Extract BPM
  let bpmMatch = normalized.match(PATTERNS.BPM_EXPLICIT);
  if (!bpmMatch) bpmMatch = normalized.match(PATTERNS.BPM_AT);
  if (!bpmMatch) bpmMatch = normalized.match(PATTERNS.BPM_AROUND);
  // Also check for bare numbers (2-3 digits) that could be BPM
  if (!bpmMatch) {
    const bareNumberMatch = normalized.match(/\b(\d{2,3})\b/);
    if (bareNumberMatch) {
      const num = parseInt(bareNumberMatch[1], 10);
      // Only treat as BPM if it's in a reasonable range
      if (num >= 60 && num <= 220) {
        bpmMatch = bareNumberMatch;
      }
    }
  }
  if (bpmMatch) {
    const bpm = parseInt(bpmMatch[1], 10);
    if (bpm >= 40 && bpm <= 300) {
      filter.bpm = bpm;
    }
  }

  // Extract time signature
  let timeSigMatch = normalized.match(PATTERNS.TIME_SIG);
  if (timeSigMatch) {
    // Convert ":" to "/" (e.g., "4:4" → "4/4")
    filter.timeSig = timeSigMatch[1].replace(':', '/');
  } else {
    // Check for space-separated format: "3 4" → "3/4"
    const timeSigSpaceMatch = normalized.match(PATTERNS.TIME_SIG_SPACE);
    if (timeSigSpaceMatch) {
      filter.timeSig = `${timeSigSpaceMatch[1]}/${timeSigSpaceMatch[2]}`;
    } else {
      // Check for word format: "three four" → "3/4"
      const timeSigWordsMatch = normalized.match(PATTERNS.TIME_SIG_WORDS);
      if (timeSigWordsMatch) {
        const raw = timeSigWordsMatch[1].toLowerCase().replace(/[- ]/g, ' ').trim();
        filter.timeSig = ALIASES.timeSig[raw];
      }
    }
  }

  // Extract genre (primary genre for backwards compatibility)
  const genreMatch = normalized.match(PATTERNS.GENRE);
  if (genreMatch) {
    const raw = genreMatch[1].toLowerCase().replace(/[- ]/g, ' ').trim();
    filter.genre = ALIASES.genre[raw] || ALIASES.genre[raw.replace(/ /g, '')] || raw;
  }

  // Extract genre tags (flexible sub-genre matching)
  const genreTags = extractGenreTags(normalized);
  if (genreTags.length > 0) {
    filter.genreTags = genreTags;
  }

  // Extract play style
  const styleMatch = normalized.match(PATTERNS.PLAY_STYLE);
  if (styleMatch) {
    const raw = styleMatch[1].toLowerCase().replace(/[- ]/g, ' ').trim();
    filter.playStyle = ALIASES.playStyle[raw] || raw;
  }

  // Extract intensity from energy words
  if (PATTERNS.INTENSITY_HIGH.test(normalized)) {
    filter.intensityMin = 18;
  } else if (PATTERNS.INTENSITY_LOW.test(normalized)) {
    filter.intensityMax = 12;
  } else if (PATTERNS.INTENSITY_MEDIUM.test(normalized)) {
    filter.intensityMin = 10;
    filter.intensityMax = 18;
  }

  return filter;
}

/**
 * Check if text looks like a groove request
 */
export function looksLikeGrooveRequest(text: string): boolean {
  const normalized = text.toLowerCase();

  // Must have at least one groove-related word
  const grooveWords = [
    'play', 'beat', 'groove', 'drum', 'bpm', 'tempo',
    'verse', 'chorus', 'bridge', 'fill', 'intro', 'outro',
    'rock', 'jazz', 'funk', 'metal', 'blues', 'latin',
    'hi-hat', 'ride', 'kick', 'snare',
  ];

  const matchCount = grooveWords.filter(word => normalized.includes(word)).length;

  // At least 2 groove-related words or explicit BPM
  return matchCount >= 2 || /\d{2,3}\s*bpm/i.test(text);
}

/**
 * Format a filter for display/debugging
 */
export function formatFilter(filter: GrooveFilter): string {
  const parts: string[] = [];

  if (filter.partType) parts.push(`part: ${filter.partType}`);
  if (filter.bpm) parts.push(`bpm: ${filter.bpm}`);
  if (filter.powerHand) parts.push(`power hand: ${filter.powerHand}`);
  if (filter.timeSig) parts.push(`time: ${filter.timeSig}`);
  if (filter.genre) parts.push(`genre: ${filter.genre}`);
  if (filter.genreTags && filter.genreTags.length > 0) parts.push(`tags: [${filter.genreTags.join(', ')}]`);
  if (filter.playStyle) parts.push(`style: ${filter.playStyle}`);
  if (filter.intensityMin !== undefined) parts.push(`intensity >= ${filter.intensityMin}`);
  if (filter.intensityMax !== undefined) parts.push(`intensity <= ${filter.intensityMax}`);

  return parts.length > 0 ? parts.join(', ') : '(no filters)';
}

/**
 * Get missing required fields from a filter
 * Required fields: BPM and power_hand
 */
export function getMissingRequiredFields(filter: GrooveFilter): ('bpm' | 'powerHand')[] {
  const missing: ('bpm' | 'powerHand')[] = [];
  if (!filter.bpm) missing.push('bpm');
  if (!filter.powerHand) missing.push('powerHand');
  return missing;
}

/**
 * Check if filter has all required fields
 */
export function hasRequiredFields(filter: GrooveFilter): boolean {
  return getMissingRequiredFields(filter).length === 0;
}

/**
 * Apply default values to a filter
 * Defaults: partType='verse', genre='Pop/Rock/Country'
 */
export function applyDefaults(filter: GrooveFilter): GrooveFilter {
  return {
    ...filter,
    partType: filter.partType || 'verse',
    genre: filter.genre || 'Pop/Rock/Country',
  };
}

/**
 * Get a human-readable clarification question for missing fields
 */
export function getClarificationQuestion(missing: ('bpm' | 'powerHand')[]): string {
  if (missing.length === 2) {
    return "What tempo and what's the power hand? Like 120 BPM on the hi-hats?";
  }
  if (missing.includes('bpm')) {
    return "What tempo are we going for?";
  }
  if (missing.includes('powerHand')) {
    return "What's the power hand? Hi-hats, ride, or something else?";
  }
  return '';
}
