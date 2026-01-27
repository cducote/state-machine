/**
 * Kit Storage Utilities
 *
 * Manages drum kit profiles and MIDI configuration in localStorage.
 * Provides CRUD operations for kits and active kit selection.
 */

import { type DrumKit, createKit } from '../database/drumKits';

// ============================================================================
// CONSTANTS
// ============================================================================

const STORAGE_KEY_KITS = 'animal_drum_kits';
const STORAGE_KEY_ACTIVE = 'animal_active_kit_id';
const STORAGE_KEY_MIDI_PORT = 'animal_midi_output_port';

// ============================================================================
// KIT CRUD OPERATIONS
// ============================================================================

/**
 * Get all saved kits from localStorage
 */
export function getKits(): DrumKit[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY_KITS);
    if (!stored) return [];
    return JSON.parse(stored) as DrumKit[];
  } catch (error) {
    console.error('[kitStorage] Failed to load kits:', error);
    return [];
  }
}

/**
 * Save a kit (create or update)
 */
export function saveKit(kit: DrumKit): void {
  try {
    const kits = getKits();
    const existingIndex = kits.findIndex(k => k.id === kit.id);

    if (existingIndex >= 0) {
      // Update existing kit
      kits[existingIndex] = kit;
    } else {
      // Add new kit
      // If this is the first kit, make it the default
      if (kits.length === 0) {
        kit.isDefault = true;
      }
      kits.push(kit);
    }

    localStorage.setItem(STORAGE_KEY_KITS, JSON.stringify(kits));

    // If this kit is the default or there's no active kit, make it active
    if (kit.isDefault || !getActiveKitId()) {
      setActiveKitId(kit.id);
    }
  } catch (error) {
    console.error('[kitStorage] Failed to save kit:', error);
  }
}

/**
 * Delete a kit by ID
 */
export function deleteKit(kitId: string): void {
  try {
    let kits = getKits();
    const kitToDelete = kits.find(k => k.id === kitId);

    // Remove the kit
    kits = kits.filter(k => k.id !== kitId);

    // If we deleted the default kit, make another one default
    if (kitToDelete?.isDefault && kits.length > 0) {
      kits[0].isDefault = true;
    }

    localStorage.setItem(STORAGE_KEY_KITS, JSON.stringify(kits));

    // If we deleted the active kit, switch to default or first available
    if (getActiveKitId() === kitId) {
      const newActive = kits.find(k => k.isDefault) || kits[0];
      if (newActive) {
        setActiveKitId(newActive.id);
      } else {
        localStorage.removeItem(STORAGE_KEY_ACTIVE);
      }
    }
  } catch (error) {
    console.error('[kitStorage] Failed to delete kit:', error);
  }
}

/**
 * Get a kit by ID
 */
export function getKitById(kitId: string): DrumKit | undefined {
  return getKits().find(k => k.id === kitId);
}

// ============================================================================
// ACTIVE KIT MANAGEMENT
// ============================================================================

/**
 * Get the active kit ID
 */
export function getActiveKitId(): string | null {
  return localStorage.getItem(STORAGE_KEY_ACTIVE);
}

/**
 * Set the active kit by ID
 */
export function setActiveKitId(kitId: string): void {
  localStorage.setItem(STORAGE_KEY_ACTIVE, kitId);
}

/**
 * Get the currently active kit (full object)
 */
export function getActiveKit(): DrumKit | null {
  const activeId = getActiveKitId();
  if (!activeId) return null;

  const kit = getKitById(activeId);
  if (!kit) {
    // Active kit ID is stale, try to find default
    const kits = getKits();
    const defaultKit = kits.find(k => k.isDefault) || kits[0];
    if (defaultKit) {
      setActiveKitId(defaultKit.id);
      return defaultKit;
    }
    return null;
  }

  return kit;
}

// ============================================================================
// DEFAULT KIT MANAGEMENT
// ============================================================================

/**
 * Set a kit as the default
 */
export function setDefaultKit(kitId: string): void {
  try {
    const kits = getKits();

    // Remove default from all kits, set on target
    for (const kit of kits) {
      kit.isDefault = kit.id === kitId;
    }

    localStorage.setItem(STORAGE_KEY_KITS, JSON.stringify(kits));
  } catch (error) {
    console.error('[kitStorage] Failed to set default kit:', error);
  }
}

/**
 * Get the default kit
 */
export function getDefaultKit(): DrumKit | null {
  const kits = getKits();
  return kits.find(k => k.isDefault) || kits[0] || null;
}

// ============================================================================
// WIZARD STATE
// ============================================================================

const STORAGE_KEY_WIZARD_COMPLETE = 'animal_kit_wizard_complete';

/**
 * Check if user has completed the kit wizard
 */
export function isWizardComplete(): boolean {
  return localStorage.getItem(STORAGE_KEY_WIZARD_COMPLETE) === 'true';
}

/**
 * Mark the wizard as complete
 */
export function setWizardComplete(): void {
  localStorage.setItem(STORAGE_KEY_WIZARD_COMPLETE, 'true');
}

/**
 * Reset wizard state (for testing)
 */
export function resetWizardState(): void {
  localStorage.removeItem(STORAGE_KEY_WIZARD_COMPLETE);
}

// ============================================================================
// CONVENIENCE FUNCTIONS
// ============================================================================

/**
 * Quick create and save a kit
 */
export function createAndSaveKit(name: string, pluginId: string): DrumKit {
  const kit = createKit(name, pluginId, getKits().length === 0);
  saveKit(kit);
  return kit;
}

/**
 * Check if user has any kits configured
 */
export function hasKits(): boolean {
  return getKits().length > 0;
}

/**
 * Get kit count
 */
export function getKitCount(): number {
  return getKits().length;
}

/**
 * Update a kit's test note
 */
export function updateKitTestNote(kitId: string, testNote: number): void {
  const kit = getKitById(kitId);
  if (kit) {
    kit.testNote = testNote;
    saveKit(kit);
  }
}

/**
 * Update a kit's notes
 */
export function updateKitNotes(kitId: string, notes: string): void {
  const kit = getKitById(kitId);
  if (kit) {
    kit.notes = notes;
    saveKit(kit);
  }
}

// ============================================================================
// MIDI PORT CONFIGURATION
// ============================================================================

/**
 * Save the MIDI output port to localStorage
 */
export function saveMidiPort(port: string): void {
  localStorage.setItem(STORAGE_KEY_MIDI_PORT, port);
}

/**
 * Get the saved MIDI output port from localStorage
 */
export function getSavedMidiPort(): string | null {
  return localStorage.getItem(STORAGE_KEY_MIDI_PORT);
}

/**
 * Check if a MIDI port has been configured
 */
export function hasMidiPortConfigured(): boolean {
  const port = getSavedMidiPort();
  return port !== null && port !== '';
}

/**
 * Clear the saved MIDI port
 */
export function clearMidiPort(): void {
  localStorage.removeItem(STORAGE_KEY_MIDI_PORT);
}

// ============================================================================
// PACK SETTINGS
// ============================================================================

const STORAGE_KEY_DISABLED_PACKS = 'animal_disabled_packs';
const STORAGE_KEY_PACK_MAPPINGS = 'animal_pack_mappings';

/**
 * Pack configuration with MIDI mapping info
 */
export interface PackConfig {
  packId: string;
  packName: string;
  enabled: boolean;
  midiMapping: 'ezdrummer' | 'iof_native' | 'gm' | 'custom';
}

/**
 * Get list of disabled pack IDs
 */
export function getDisabledPacks(): string[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY_DISABLED_PACKS);
    if (!stored) return [];
    return JSON.parse(stored) as string[];
  } catch {
    return [];
  }
}

/**
 * Set the list of disabled pack IDs
 */
export function setDisabledPacks(packIds: string[]): void {
  localStorage.setItem(STORAGE_KEY_DISABLED_PACKS, JSON.stringify(packIds));
}

/**
 * Check if a pack is enabled
 */
export function isPackEnabled(packId: string): boolean {
  const disabled = getDisabledPacks();
  return !disabled.includes(packId);
}

/**
 * Toggle pack enabled/disabled state
 */
export function togglePack(packId: string): boolean {
  const disabled = getDisabledPacks();
  const isDisabled = disabled.includes(packId);

  if (isDisabled) {
    // Enable it (remove from disabled list)
    setDisabledPacks(disabled.filter(id => id !== packId));
    return true; // Now enabled
  } else {
    // Disable it (add to disabled list)
    setDisabledPacks([...disabled, packId]);
    return false; // Now disabled
  }
}

/**
 * Get pack MIDI mapping overrides
 * Key: packId, Value: mapping type
 */
export function getPackMappings(): Record<string, string> {
  try {
    const stored = localStorage.getItem(STORAGE_KEY_PACK_MAPPINGS);
    if (!stored) return {};
    return JSON.parse(stored);
  } catch {
    return {};
  }
}

/**
 * Set MIDI mapping for a specific pack
 */
export function setPackMapping(packId: string, mapping: string): void {
  const mappings = getPackMappings();
  mappings[packId] = mapping;
  localStorage.setItem(STORAGE_KEY_PACK_MAPPINGS, JSON.stringify(mappings));
}

/**
 * Get MIDI mapping for a pack (with auto-detection fallback)
 */
export function getPackMidiMapping(packId: string, packName: string): string {
  // Check for user override first
  const overrides = getPackMappings();
  if (overrides[packId]) {
    return overrides[packId];
  }

  // Auto-detect based on pack name
  const lowerName = packName.toLowerCase();
  if (lowerName.includes('iof')) return 'iof_native';
  if (lowerName.includes('ezdrummer') || lowerName.includes('ezx') || lowerName.includes('toontrack')) return 'ezdrummer';
  if (lowerName.includes('superior')) return 'ezdrummer';

  // Default to EZdrummer (most common)
  return 'ezdrummer';
}

// ============================================================================
// CONFIG VALIDATION
// ============================================================================

/**
 * Check if all required configuration is complete
 * Used by guards to determine if user can start a session
 */
export function isConfigComplete(): boolean {
  // MIDI port must be configured
  return hasMidiPortConfigured();
}
