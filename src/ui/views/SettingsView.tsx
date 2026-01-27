/**
 * Settings View - Configuration Tab
 *
 * Displays and manages Animal settings:
 * - Drum Kit profiles with plugin-specific setup instructions
 * - Virtual MIDI output port selection
 * - Test Note button to verify connection
 * - MIDI library statistics
 */

import { useState, useEffect, useCallback } from 'react';
import { listMidiPorts, sendTestNote, type MidiPortInfo } from '../../adapters/virtualMidiAdapter';
import grooveData from '../../data/grooves.json';
import {
  DRUM_PLUGINS,
  MIDI_DRUM_NOTES,
  getPluginById,
  type DrumKit,
} from '../../database/drumKits';
import {
  getKits,
  getActiveKit,
  setActiveKitId,
  deleteKit,
  saveKit,
  hasKits,
  isWizardComplete,
  createAndSaveKit,
  saveMidiPort,
  getSavedMidiPort,
  getDisabledPacks,
  togglePack,
  getPackMidiMapping,
  setPackMapping,
} from '../../utils/kitStorage';
import { getAllPacks } from '../../database/grooveQuery';
import { KitWizard } from '../components/KitWizard';
import { KitCard } from '../components/KitCard';

// MIDI mapping options for packs
const MIDI_MAPPING_OPTIONS = [
  { id: 'ezdrummer', name: 'EZdrummer / Toontrack' },
  { id: 'iof_native', name: 'IOF Native' },
  { id: 'gm', name: 'General MIDI' },
];

// ============================================================================
// TYPES
// ============================================================================

interface LibraryStats {
  totalGrooves: number;
  packs: { name: string; count: number }[];
}

interface EditingKit {
  kit: DrumKit;
  name: string;
  testNote: number;
  notes: string;
}

// ============================================================================
// HELPERS
// ============================================================================

function getLibraryStats(): LibraryStats {
  const packCounts = new Map<string, number>();

  for (const groove of (grooveData as { grooves: { packName: string }[] }).grooves) {
    const count = packCounts.get(groove.packName) || 0;
    packCounts.set(groove.packName, count + 1);
  }

  const packs = Array.from(packCounts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  return {
    totalGrooves: (grooveData as { grooves: unknown[] }).grooves.length,
    packs,
  };
}

// ============================================================================
// COMPONENT
// ============================================================================

interface SettingsViewProps {
  currentMidiPort?: string;
  onMidiPortChange?: (port: string) => void;
}

export function SettingsView({ currentMidiPort, onMidiPortChange }: SettingsViewProps) {
  const [midiPorts, setMidiPorts] = useState<MidiPortInfo | null>(null);
  // Load saved port from localStorage, fall back to prop, then empty
  const [selectedPort, setSelectedPort] = useState<string>(() => {
    return getSavedMidiPort() || currentMidiPort || '';
  });
  const [isScanning, setIsScanning] = useState(false);
  const [testNoteStatus, setTestNoteStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [libraryStats] = useState<LibraryStats>(() => getLibraryStats());

  // Kit state
  const [kits, setKits] = useState<DrumKit[]>([]);
  const [activeKit, setActiveKit] = useState<DrumKit | null>(null);
  const [showWizard, setShowWizard] = useState(false);
  const [showNewKitForm, setShowNewKitForm] = useState(false);
  const [newKitName, setNewKitName] = useState('');
  const [newKitPluginId, setNewKitPluginId] = useState('');
  const [editingKit, setEditingKit] = useState<EditingKit | null>(null);

  // Pack state
  const [packs] = useState(() => getAllPacks());
  const [disabledPacks, setDisabledPacks] = useState<string[]>(() => getDisabledPacks());

  // Load kits on mount
  useEffect(() => {
    refreshKits();
    // Show wizard if no kits and wizard not completed
    if (!hasKits() && !isWizardComplete()) {
      setShowWizard(true);
    }
  }, []);

  const refreshKits = () => {
    setKits(getKits());
    setActiveKit(getActiveKit());
  };

  // Get plugin for active kit
  const activePlugin = activeKit ? getPluginById(activeKit.pluginId) : null;

  // Scan for MIDI ports on mount
  useEffect(() => {
    scanPorts();
  }, []);

  const scanPorts = useCallback(async () => {
    setIsScanning(true);
    try {
      const ports = await listMidiPorts();
      setMidiPorts(ports);

      // Auto-select first available output if none selected
      if (!selectedPort && ports.outputs.length > 0) {
        const preferred = ports.outputs.find(p =>
          p.toLowerCase().includes('logic') || p.toLowerCase().includes('iac')
        );
        const autoSelected = preferred || ports.outputs[0];
        setSelectedPort(autoSelected);
        saveMidiPort(autoSelected); // Persist auto-selection too
      }
    } catch (error) {
      console.error('[SettingsView] Failed to scan MIDI ports:', error);
    } finally {
      setIsScanning(false);
    }
  }, [selectedPort]);

  const handlePortChange = (port: string) => {
    setSelectedPort(port);
    saveMidiPort(port); // Persist to localStorage
    onMidiPortChange?.(port);
  };

  const handleTestNote = async () => {
    const noteToSend = activeKit?.testNote || 38; // Default to snare
    setTestNoteStatus('sending');
    try {
      await sendTestNote(noteToSend);
      setTestNoteStatus('sent');
      setTimeout(() => setTestNoteStatus('idle'), 2000);
    } catch (error) {
      console.error('[SettingsView] Test note failed:', error);
      setTestNoteStatus('error');
      setTimeout(() => setTestNoteStatus('idle'), 3000);
    }
  };

  // Kit management handlers
  const handleKitSelect = (kitId: string) => {
    setActiveKitId(kitId);
    refreshKits();
  };

  const handleKitDelete = (kitId: string) => {
    deleteKit(kitId);
    refreshKits();
  };

  const handleKitEdit = (kit: DrumKit) => {
    setEditingKit({
      kit,
      name: kit.name,
      testNote: kit.testNote,
      notes: kit.notes || '',
    });
  };

  const handleSaveEdit = () => {
    if (!editingKit) return;
    const updated = {
      ...editingKit.kit,
      name: editingKit.name,
      testNote: editingKit.testNote,
      notes: editingKit.notes,
    };
    saveKit(updated);
    setEditingKit(null);
    refreshKits();
  };

  const handleCreateKit = () => {
    if (!newKitName.trim() || !newKitPluginId) return;
    createAndSaveKit(newKitName.trim(), newKitPluginId);
    setNewKitName('');
    setNewKitPluginId('');
    setShowNewKitForm(false);
    refreshKits();
  };

  const handleWizardComplete = () => {
    setShowWizard(false);
    refreshKits();
  };

  // Get test note info
  const testNoteInfo = MIDI_DRUM_NOTES.find(n => n.note === (activeKit?.testNote || 38));

  return (
    <div className="settings-view">
      {/* Wizard Modal */}
      {showWizard && (
        <KitWizard
          onComplete={handleWizardComplete}
          onCancel={() => setShowWizard(false)}
        />
      )}

      {/* Edit Kit Modal */}
      {editingKit && (
        <div className="kit-edit-overlay">
          <div className="kit-edit-modal">
            <h3>Edit Kit</h3>
            <div className="edit-field">
              <label>Name</label>
              <input
                type="text"
                value={editingKit.name}
                onChange={(e) => setEditingKit({ ...editingKit, name: e.target.value })}
              />
            </div>
            <div className="edit-field">
              <label>Test Note</label>
              <select
                value={editingKit.testNote}
                onChange={(e) => setEditingKit({ ...editingKit, testNote: Number(e.target.value) })}
              >
                {MIDI_DRUM_NOTES.map(note => (
                  <option key={note.note} value={note.note}>
                    {note.name} ({note.note})
                  </option>
                ))}
              </select>
            </div>
            <div className="edit-field">
              <label>Notes (optional)</label>
              <textarea
                value={editingKit.notes}
                onChange={(e) => setEditingKit({ ...editingKit, notes: e.target.value })}
                placeholder="Add any notes about this kit..."
                rows={3}
              />
            </div>
            <div className="edit-actions">
              <button className="btn cancel" onClick={() => setEditingKit(null)}>Cancel</button>
              <button className="btn save" onClick={handleSaveEdit}>Save</button>
            </div>
          </div>
        </div>
      )}

      <div className="settings-container">
        {/* Drum Kits Section */}
        <section className="settings-section">
          <h2 className="settings-section-title">
            <span className="settings-icon">🥁</span>
            Drum Kits
          </h2>

          <div className="settings-card">
            {/* Active Kit Selector */}
            {kits.length > 0 && (
              <div className="active-kit-row">
                <label>Active Kit:</label>
                <select
                  className="kit-select"
                  value={activeKit?.id || ''}
                  onChange={(e) => handleKitSelect(e.target.value)}
                >
                  {kits.map(kit => (
                    <option key={kit.id} value={kit.id}>{kit.name}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Kit Cards */}
            <div className="kit-list">
              {kits.map(kit => (
                <KitCard
                  key={kit.id}
                  kit={kit}
                  isActive={kit.id === activeKit?.id}
                  onSelect={handleKitSelect}
                  onEdit={handleKitEdit}
                  onDelete={handleKitDelete}
                />
              ))}
            </div>

            {/* New Kit Form */}
            {showNewKitForm ? (
              <div className="new-kit-form">
                <h4>Create New Kit</h4>
                <div className="form-row">
                  <label>Plugin:</label>
                  <select
                    value={newKitPluginId}
                    onChange={(e) => setNewKitPluginId(e.target.value)}
                  >
                    <option value="">Select a plugin...</option>
                    {DRUM_PLUGINS.map(plugin => (
                      <option key={plugin.id} value={plugin.id}>
                        {plugin.name} ({plugin.vendor})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-row">
                  <label>Kit Name:</label>
                  <input
                    type="text"
                    value={newKitName}
                    onChange={(e) => setNewKitName(e.target.value)}
                    placeholder="e.g., My Rock Kit"
                  />
                </div>
                <div className="form-actions">
                  <button className="btn cancel" onClick={() => setShowNewKitForm(false)}>
                    Cancel
                  </button>
                  <button
                    className="btn create"
                    onClick={handleCreateKit}
                    disabled={!newKitName.trim() || !newKitPluginId}
                  >
                    Create Kit
                  </button>
                </div>
              </div>
            ) : (
              <button className="add-kit-btn" onClick={() => setShowNewKitForm(true)}>
                + New Kit
              </button>
            )}

            {/* Run wizard again button */}
            {kits.length > 0 && (
              <button className="wizard-btn-link" onClick={() => setShowWizard(true)}>
                Run Setup Wizard Again
              </button>
            )}
          </div>

          {/* Setup Instructions for Active Plugin */}
          {activePlugin && (
            <div className="settings-card instructions-card">
              <div className="instructions-header">
                <span className="info-icon">📋</span>
                Setup Instructions for {activePlugin.name}
              </div>
              <div className="instructions-body">
                <p className="instructions-intro">
                  Not hearing drums? Configure your plugin:
                </p>
                <ol className="setup-steps">
                  {activePlugin.setupInstructions.map((step, index) => (
                    <li key={index}>{step}</li>
                  ))}
                </ol>
                {activePlugin.midiMapSetting && (
                  <div className="mapping-note">
                    <strong>Required MIDI Mapping:</strong> {activePlugin.midiMapSetting}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* MIDI Output Section */}
        <section className="settings-section">
          <h2 className="settings-section-title">
            <span className="settings-icon">🎹</span>
            Virtual MIDI Output
          </h2>

          <div className="settings-card">
            <div className="midi-port-row">
              <label htmlFor="midi-port-select">Output Port:</label>
              <select
                id="midi-port-select"
                className="midi-port-select"
                value={selectedPort}
                onChange={(e) => handlePortChange(e.target.value)}
                disabled={isScanning}
              >
                {!midiPorts && <option value="">Loading...</option>}
                {midiPorts && midiPorts.outputs.length === 0 && (
                  <option value="">No MIDI outputs found</option>
                )}
                {midiPorts?.outputs.map((port) => (
                  <option key={port} value={port}>
                    {port}
                  </option>
                ))}
              </select>
              <button
                className="scan-button"
                onClick={scanPorts}
                disabled={isScanning}
              >
                {isScanning ? '...' : 'Scan'}
              </button>
            </div>

            <div className="test-note-row">
              <button
                className={`test-note-button ${testNoteStatus}`}
                onClick={handleTestNote}
                disabled={testNoteStatus === 'sending' || !selectedPort}
              >
                {testNoteStatus === 'idle' && `🥁 Test ${testNoteInfo?.name || 'Snare'}`}
                {testNoteStatus === 'sending' && '🥁 Sending...'}
                {testNoteStatus === 'sent' && '✅ Sent!'}
                {testNoteStatus === 'error' && '❌ Failed'}
              </button>
              <span className="test-note-hint">
                Sends {testNoteInfo?.name || 'snare'} hit to verify MIDI connection
              </span>
            </div>
          </div>
        </section>

        {/* Pack Management Section */}
        <section className="settings-section">
          <h2 className="settings-section-title">
            <span className="settings-icon">📁</span>
            MIDI Packs
          </h2>

          <div className="settings-card">
            <div className="library-stats">
              <div className="library-total">
                <span className="stat-value">{libraryStats.totalGrooves.toLocaleString()}</span>
                <span className="stat-label">grooves indexed</span>
              </div>
            </div>

            <div className="pack-settings-list">
              {packs.map((pack) => {
                const isEnabled = !disabledPacks.includes(pack.packId);
                const currentMapping = getPackMidiMapping(pack.packId, pack.packName);

                return (
                  <div key={pack.packId} className={`pack-settings-row ${!isEnabled ? 'disabled' : ''}`}>
                    <label className="pack-toggle">
                      <input
                        type="checkbox"
                        checked={isEnabled}
                        onChange={() => {
                          togglePack(pack.packId);
                          setDisabledPacks(getDisabledPacks());
                        }}
                      />
                      <span className="pack-info">
                        <span className="pack-name">{pack.packName}</span>
                        <span className="pack-count">{pack.count} grooves</span>
                      </span>
                    </label>

                    <select
                      className="pack-mapping-select"
                      value={currentMapping}
                      onChange={(e) => {
                        setPackMapping(pack.packId, e.target.value);
                        // Force re-render
                        setDisabledPacks([...disabledPacks]);
                      }}
                      disabled={!isEnabled}
                    >
                      {MIDI_MAPPING_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.name}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>

            <div className="pack-settings-note">
              <strong>MIDI Mapping:</strong> Select the mapping format each pack uses.
              Animal will remap notes to match your drum plugin.
            </div>
          </div>
        </section>

        {/* DAW Setup Instructions */}
        <section className="settings-section">
          <h2 className="settings-section-title">
            <span className="settings-icon">🎛️</span>
            DAW Track Setup
          </h2>

          <div className="settings-card instructions-card">
            <div className="instructions-header">
              <span className="warning-icon">⚠️</span>
              Manual Configuration Required
            </div>

            <ol className="setup-steps">
              <li>Open your DAW (Logic Pro, Pro Tools, Ableton, etc.)</li>
              <li>Create a <strong>Software Instrument</strong> track</li>
              <li>Set the track's MIDI input to: <code>{selectedPort || 'Logic Pro Virtual In'}</code></li>
              <li>Load a drum plugin (EZdrummer, Superior Drummer, etc.)</li>
              <li>Click <strong>"Test Snare"</strong> above to verify the connection</li>
              <li>You should hear a snare hit when the test note is sent</li>
            </ol>

            <div className="instructions-note">
              <strong>Note:</strong> Animal sends MIDI through the virtual port. Your DAW must be
              configured to receive on the correct track.
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
