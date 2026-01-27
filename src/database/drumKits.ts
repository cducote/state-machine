/**
 * Drum Kit Profile System
 *
 * A Kit is a saved configuration profile that stores:
 * - Plugin name (e.g., "IOF Drummer", "EZdrummer 3")
 * - Setup instructions specific to that plugin
 * - User's custom notes/preferences
 *
 * All grooves use EZdrummer 3 MIDI mapping as the standard.
 * Users configure their plugin to use EZdrummer 3 compatible mapping.
 */

// ============================================================================
// TYPES
// ============================================================================

export interface DrumKit {
  id: string;                    // UUID
  name: string;                  // "IOF Pop Punk", "Main EZdrummer"
  pluginId: string;              // "iof" | "ezdrummer3" | "ezdrummer2" | etc
  pluginName: string;            // "IOF Drummer"
  testNote: number;              // Default 38 (snare)
  createdAt: string;             // ISO date string
  isDefault: boolean;            // First kit created becomes default
  notes?: string;                // User's custom notes
}

export interface DrumPlugin {
  id: string;                    // "iof", "ezdrummer3"
  name: string;                  // "IOF Drummer"
  vendor: string;                // "Indie Composer Productions"
  setupInstructions: string[];   // Step-by-step setup guide
  midiMapSetting?: string;       // "Select EZdrummer 3 from Mapping dropdown"
}

// ============================================================================
// PLUGIN DEFINITIONS
// ============================================================================

export const DRUM_PLUGINS: DrumPlugin[] = [
  {
    id: 'ezdrummer3',
    name: 'EZdrummer 3',
    vendor: 'Toontrack',
    setupInstructions: [
      'EZdrummer 3 uses the standard mapping by default',
      'No additional configuration needed',
      'Click "Test Snare" below to verify connection',
    ],
  },
  {
    id: 'iof',
    name: 'IOF Drummer',
    vendor: 'Indie Composer Productions',
    setupInstructions: [
      'Click the Settings cog in IOF Drummer',
      'Go to the "Mapping" section',
      'Select "EZdrummer 3" from the dropdown',
      'Click "Test Snare" below to verify',
    ],
    midiMapSetting: 'EZdrummer 3',
  },
  {
    id: 'superiordrummer3',
    name: 'Superior Drummer 3',
    vendor: 'Toontrack',
    setupInstructions: [
      'Superior Drummer 3 uses Toontrack standard mapping',
      'Compatible with EZdrummer grooves by default',
      'Click "Test Snare" below to verify connection',
    ],
  },
  {
    id: 'ezdrummer2',
    name: 'EZdrummer 2',
    vendor: 'Toontrack',
    setupInstructions: [
      'EZdrummer 2 uses the Toontrack standard mapping',
      'Compatible with EZdrummer 3 grooves by default',
      'Click "Test Snare" below to verify connection',
    ],
  },
  {
    id: 'addictivedrums2',
    name: 'Addictive Drums 2',
    vendor: 'XLN Audio',
    setupInstructions: [
      'Open Addictive Drums 2 Settings',
      'Go to "MIDI Map" section',
      'Select "GM (General MIDI)" or "EZdrummer" mapping',
      'Click "Test Snare" below to verify',
    ],
    midiMapSetting: 'GM or EZdrummer',
  },
  {
    id: 'bfd3',
    name: 'BFD3',
    vendor: 'BFD Drums',
    setupInstructions: [
      'Open BFD3 Key Map editor',
      'Load a GM-compatible key map preset',
      'Or manually map Snare to MIDI note 38',
      'Click "Test Snare" below to verify',
    ],
    midiMapSetting: 'GM Key Map',
  },
  {
    id: 'kontakt',
    name: 'Kontakt (Drums)',
    vendor: 'Native Instruments',
    setupInstructions: [
      'Drum mapping varies by Kontakt library',
      'Check your library\'s MIDI mapping documentation',
      'Many libraries support GM mapping mode',
      'Click "Test Snare" below to verify',
    ],
  },
  {
    id: 'slate',
    name: 'Steven Slate Drums',
    vendor: 'Slate Digital',
    setupInstructions: [
      'Open SSD5 Settings/Preferences',
      'Go to MIDI Mapping section',
      'Select "GM" or "EZdrummer" preset',
      'Click "Test Snare" below to verify',
    ],
    midiMapSetting: 'GM or EZdrummer',
  },
  {
    id: 'getsoundgb',
    name: 'GetGood Drums',
    vendor: 'GetGood Drums',
    setupInstructions: [
      'Open GetGood Drums Settings',
      'Check MIDI mapping configuration',
      'Ensure snare is mapped to note 38',
      'Click "Test Snare" below to verify',
    ],
  },
  {
    id: 'other',
    name: 'Other / Custom',
    vendor: 'Various',
    setupInstructions: [
      'Check your plugin\'s MIDI mapping settings',
      'Look for "GM", "General MIDI", or "EZdrummer" mapping',
      'Ensure snare is mapped to MIDI note 38 (D2)',
      'Click "Test Snare" below to verify',
    ],
  },
];

// ============================================================================
// HELPERS
// ============================================================================

/**
 * Get a plugin definition by ID
 */
export function getPluginById(pluginId: string): DrumPlugin | undefined {
  return DRUM_PLUGINS.find(p => p.id === pluginId);
}

/**
 * Get all plugin options for dropdown
 */
export function getPluginOptions(): { id: string; name: string; vendor: string }[] {
  return DRUM_PLUGINS.map(p => ({
    id: p.id,
    name: p.name,
    vendor: p.vendor,
  }));
}

/**
 * Generate a unique ID for a new kit
 */
export function generateKitId(): string {
  return `kit_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Create a new kit with default values
 */
export function createKit(
  name: string,
  pluginId: string,
  isDefault: boolean = false
): DrumKit {
  const plugin = getPluginById(pluginId);
  return {
    id: generateKitId(),
    name,
    pluginId,
    pluginName: plugin?.name || 'Unknown Plugin',
    testNote: 38, // Snare is the default test note
    createdAt: new Date().toISOString(),
    isDefault,
  };
}

// ============================================================================
// MIDI NOTE REFERENCE
// ============================================================================

/**
 * Common MIDI drum notes (GM Standard)
 * Used for test note dropdown options
 */
export const MIDI_DRUM_NOTES = [
  { note: 36, name: 'Kick', description: 'Bass Drum (C2)' },
  { note: 38, name: 'Snare', description: 'Acoustic Snare (D2)' },
  { note: 42, name: 'Hi-Hat Closed', description: 'Closed Hi-Hat (F#2)' },
  { note: 46, name: 'Hi-Hat Open', description: 'Open Hi-Hat (A#2)' },
  { note: 49, name: 'Crash', description: 'Crash Cymbal 1 (C#3)' },
  { note: 51, name: 'Ride', description: 'Ride Cymbal 1 (D#3)' },
  { note: 41, name: 'Low Tom', description: 'Low Floor Tom (F2)' },
  { note: 45, name: 'Mid Tom', description: 'Low Tom (A2)' },
  { note: 48, name: 'High Tom', description: 'Hi-Mid Tom (C3)' },
];

/**
 * Get note info by MIDI number
 */
export function getNoteInfo(note: number): { name: string; description: string } | undefined {
  return MIDI_DRUM_NOTES.find(n => n.note === note);
}

// ============================================================================
// MIDI NOTE MAPPING SYSTEM
// ============================================================================

/**
 * Supported MIDI mapping formats
 * Each format defines how drum sounds map to MIDI note numbers
 */
export type MidiMappingId = 'ezdrummer' | 'iof_native' | 'gm' | 'custom';

/**
 * Semantic drum sound names (kit-agnostic)
 */
export type DrumSound =
  | 'kick'
  | 'snare'
  | 'snare_rim'
  | 'snare_ghost'
  | 'hihat_closed'
  | 'hihat_open'
  | 'hihat_pedal'
  | 'ride'
  | 'ride_bell'
  | 'crash1'
  | 'crash2'
  | 'tom_high'
  | 'tom_mid'
  | 'tom_low'
  | 'tom_floor';

/**
 * A MIDI mapping defines which note numbers correspond to which drum sounds
 * Key: MIDI note number, Value: drum sound name
 */
export interface MidiMapping {
  id: MidiMappingId;
  name: string;
  description: string;
  noteToSound: Map<number, DrumSound>;
  soundToNote: Map<DrumSound, number>;
}

/**
 * EZdrummer 3 / Toontrack Standard Mapping
 * This is our reference/canonical mapping
 */
const EZDRUMMER_NOTE_MAP: [number, DrumSound][] = [
  [36, 'kick'],
  [38, 'snare'],
  [37, 'snare_rim'],
  [40, 'snare_ghost'],
  [42, 'hihat_closed'],
  [46, 'hihat_open'],
  [44, 'hihat_pedal'],
  [51, 'ride'],
  [53, 'ride_bell'],
  [49, 'crash1'],
  [57, 'crash2'],
  [48, 'tom_high'],
  [47, 'tom_mid'],
  [45, 'tom_low'],
  [43, 'tom_floor'],
];

/**
 * IOF Drummer Native Mapping
 * Based on analysis of IOF MIDI files
 */
const IOF_NATIVE_NOTE_MAP: [number, DrumSound][] = [
  [24, 'kick'],
  [26, 'snare'],
  [25, 'snare_rim'],
  [27, 'snare_ghost'],
  [33, 'hihat_closed'],
  [34, 'hihat_open'],
  [32, 'hihat_pedal'],
  [35, 'ride'],
  [36, 'ride_bell'],
  [37, 'crash1'],
  [38, 'crash2'],
  [43, 'tom_high'],
  [42, 'tom_mid'],
  [41, 'tom_low'],
  [40, 'tom_floor'],
];

/**
 * General MIDI (GM) Drum Mapping
 */
const GM_NOTE_MAP: [number, DrumSound][] = [
  [36, 'kick'],
  [38, 'snare'],
  [37, 'snare_rim'],
  [40, 'snare_ghost'],
  [42, 'hihat_closed'],
  [46, 'hihat_open'],
  [44, 'hihat_pedal'],
  [51, 'ride'],
  [53, 'ride_bell'],
  [49, 'crash1'],
  [57, 'crash2'],
  [50, 'tom_high'],
  [48, 'tom_mid'],
  [47, 'tom_low'],
  [45, 'tom_floor'],
];

function createMapping(
  id: MidiMappingId,
  name: string,
  description: string,
  noteMap: [number, DrumSound][]
): MidiMapping {
  const noteToSound = new Map<number, DrumSound>();
  const soundToNote = new Map<DrumSound, number>();

  for (const [note, sound] of noteMap) {
    noteToSound.set(note, sound);
    soundToNote.set(sound, note);
  }

  return { id, name, description, noteToSound, soundToNote };
}

/**
 * All supported MIDI mappings
 */
export const MIDI_MAPPINGS: Record<MidiMappingId, MidiMapping> = {
  ezdrummer: createMapping(
    'ezdrummer',
    'EZdrummer 3 / Toontrack',
    'Standard Toontrack mapping used by EZdrummer 3 and Superior Drummer',
    EZDRUMMER_NOTE_MAP
  ),
  iof_native: createMapping(
    'iof_native',
    'IOF Native',
    'Native mapping used by IOF Drummer MIDI files',
    IOF_NATIVE_NOTE_MAP
  ),
  gm: createMapping(
    'gm',
    'General MIDI (GM)',
    'Standard General MIDI drum mapping',
    GM_NOTE_MAP
  ),
  custom: createMapping(
    'custom',
    'Custom',
    'User-defined mapping',
    [] // Empty - will be populated by user
  ),
};

/**
 * Create a note remapping table from source format to target format
 * Returns a Map where key = source note, value = target note
 */
export function createNoteRemapTable(
  sourceMapping: MidiMappingId,
  targetMapping: MidiMappingId
): Map<number, number> {
  const remap = new Map<number, number>();

  if (sourceMapping === targetMapping) {
    return remap; // No remapping needed
  }

  const source = MIDI_MAPPINGS[sourceMapping];
  const target = MIDI_MAPPINGS[targetMapping];

  // For each note in the source mapping, find the corresponding note in target
  for (const [sourceNote, sound] of source.noteToSound) {
    const targetNote = target.soundToNote.get(sound);
    if (targetNote !== undefined && sourceNote !== targetNote) {
      remap.set(sourceNote, targetNote);
    }
  }

  return remap;
}

/**
 * Get a printable remap table for debugging
 */
export function formatRemapTable(remap: Map<number, number>): string {
  if (remap.size === 0) return 'No remapping needed';

  const lines: string[] = [];
  for (const [from, to] of remap) {
    lines.push(`  ${from} → ${to}`);
  }
  return lines.join('\n');
}

// ============================================================================
// PACK MAPPING METADATA
// ============================================================================

/**
 * Mapping info for known MIDI packs
 * Key: pack identifier (matches packName or folder pattern)
 */
export const PACK_MAPPINGS: Record<string, MidiMappingId> = {
  // IOF packs use native IOF mapping
  'iof_drummer': 'iof_native',
  'IOF Drummer': 'iof_native',

  // Toontrack/EZdrummer packs use EZdrummer mapping
  'EZX': 'ezdrummer',
  'EZdrummer': 'ezdrummer',
  'Superior Drummer': 'ezdrummer',

  // Generic GM packs
  'GM': 'gm',
  'General MIDI': 'gm',
};

/**
 * Determine the MIDI mapping for a pack based on its name
 * Returns the mapping ID or 'ezdrummer' as default (most common)
 */
export function getPackMapping(packName: string): MidiMappingId {
  // Check exact matches first
  if (PACK_MAPPINGS[packName]) {
    return PACK_MAPPINGS[packName];
  }

  // Check partial matches
  const lowerName = packName.toLowerCase();
  if (lowerName.includes('iof')) return 'iof_native';
  if (lowerName.includes('ezdrummer') || lowerName.includes('toontrack')) return 'ezdrummer';
  if (lowerName.includes('superior')) return 'ezdrummer';

  // Default to EZdrummer mapping (most common)
  return 'ezdrummer';
}
