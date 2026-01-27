/**
 * Kit Wizard - First-time setup wizard for drum kit configuration
 *
 * Guides users through:
 * 1. Plugin selection
 * 2. Kit naming
 * 3. Plugin-specific setup instructions
 * 4. Test note verification
 */

import { useState } from 'react';
import { DRUM_PLUGINS, getPluginById, type DrumPlugin } from '../../database/drumKits';
import { createAndSaveKit, setWizardComplete } from '../../utils/kitStorage';
import { sendTestNote } from '../../adapters/virtualMidiAdapter';

// ============================================================================
// TYPES
// ============================================================================

interface KitWizardProps {
  onComplete: () => void;
  onCancel?: () => void;
}

type WizardStep = 'plugin' | 'name' | 'setup' | 'test';

// ============================================================================
// COMPONENT
// ============================================================================

export function KitWizard({ onComplete, onCancel }: KitWizardProps) {
  const [step, setStep] = useState<WizardStep>('plugin');
  const [selectedPluginId, setSelectedPluginId] = useState<string>('');
  const [kitName, setKitName] = useState('');
  const [testStatus, setTestStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  const selectedPlugin = selectedPluginId ? getPluginById(selectedPluginId) : null;

  // Generate a suggested kit name based on plugin
  const getSuggestedName = (plugin: DrumPlugin): string => {
    return `My ${plugin.name}`;
  };

  const handlePluginSelect = (pluginId: string) => {
    setSelectedPluginId(pluginId);
    const plugin = getPluginById(pluginId);
    if (plugin) {
      setKitName(getSuggestedName(plugin));
    }
  };

  const handleNext = () => {
    if (step === 'plugin' && selectedPluginId) {
      setStep('name');
    } else if (step === 'name' && kitName.trim()) {
      setStep('setup');
    } else if (step === 'setup') {
      setStep('test');
    }
  };

  const handleBack = () => {
    if (step === 'name') setStep('plugin');
    else if (step === 'setup') setStep('name');
    else if (step === 'test') setStep('setup');
  };

  const handleTestNote = async () => {
    setTestStatus('sending');
    try {
      await sendTestNote(38); // Snare
      setTestStatus('sent');
      setTimeout(() => setTestStatus('idle'), 2000);
    } catch {
      setTestStatus('error');
      setTimeout(() => setTestStatus('idle'), 3000);
    }
  };

  const handleComplete = () => {
    // Create and save the kit
    createAndSaveKit(kitName.trim(), selectedPluginId);
    setWizardComplete();
    onComplete();
  };

  return (
    <div className="kit-wizard-overlay">
      <div className="kit-wizard">
        {/* Header */}
        <div className="wizard-header">
          <h2>Set Up Your Drum Plugin</h2>
          <div className="wizard-steps">
            <span className={`step ${step === 'plugin' ? 'active' : ''}`}>1. Plugin</span>
            <span className="step-arrow">→</span>
            <span className={`step ${step === 'name' ? 'active' : ''}`}>2. Name</span>
            <span className="step-arrow">→</span>
            <span className={`step ${step === 'setup' ? 'active' : ''}`}>3. Setup</span>
            <span className="step-arrow">→</span>
            <span className={`step ${step === 'test' ? 'active' : ''}`}>4. Test</span>
          </div>
        </div>

        {/* Content */}
        <div className="wizard-content">
          {/* Step 1: Plugin Selection */}
          {step === 'plugin' && (
            <div className="wizard-step">
              <h3>Which drum plugin are you using?</h3>
              <p className="step-hint">Select your plugin so we can show you the right setup instructions.</p>
              <div className="plugin-grid">
                {DRUM_PLUGINS.map(plugin => (
                  <button
                    key={plugin.id}
                    className={`plugin-option ${selectedPluginId === plugin.id ? 'selected' : ''}`}
                    onClick={() => handlePluginSelect(plugin.id)}
                  >
                    <span className="plugin-name">{plugin.name}</span>
                    <span className="plugin-vendor">{plugin.vendor}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step 2: Kit Name */}
          {step === 'name' && (
            <div className="wizard-step">
              <h3>Name this kit</h3>
              <p className="step-hint">Give your kit a memorable name. You can create multiple kits for different projects.</p>
              <input
                type="text"
                className="kit-name-input"
                value={kitName}
                onChange={(e) => setKitName(e.target.value)}
                placeholder="e.g., My IOF Drummer, Rock Kit, Jazz Setup"
                autoFocus
              />
              {selectedPlugin && (
                <div className="selected-plugin-info">
                  <span className="label">Plugin:</span>
                  <span className="value">{selectedPlugin.name}</span>
                </div>
              )}
            </div>
          )}

          {/* Step 3: Setup Instructions */}
          {step === 'setup' && selectedPlugin && (
            <div className="wizard-step">
              <h3>Configure {selectedPlugin.name}</h3>
              <p className="step-hint">Follow these steps to set up your plugin for Animal grooves:</p>
              <div className="setup-instructions">
                <ol>
                  {selectedPlugin.setupInstructions.map((instruction, index) => (
                    <li key={index}>{instruction}</li>
                  ))}
                </ol>
                {selectedPlugin.midiMapSetting && (
                  <div className="mapping-note">
                    <strong>MIDI Mapping:</strong> Set to "{selectedPlugin.midiMapSetting}"
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Step 4: Test */}
          {step === 'test' && (
            <div className="wizard-step">
              <h3>Test Your Connection</h3>
              <p className="step-hint">Click the button below to send a test snare hit. You should hear it in your DAW.</p>
              <div className="test-section">
                <button
                  className={`test-button ${testStatus}`}
                  onClick={handleTestNote}
                  disabled={testStatus === 'sending'}
                >
                  {testStatus === 'idle' && 'Test Snare'}
                  {testStatus === 'sending' && 'Sending...'}
                  {testStatus === 'sent' && 'Sent!'}
                  {testStatus === 'error' && 'Failed'}
                </button>
                <p className="test-hint">
                  {testStatus === 'sent'
                    ? 'Did you hear a snare hit? If yes, click "Finish" below!'
                    : testStatus === 'error'
                      ? 'Could not send MIDI. Check your MIDI port settings.'
                      : 'Make sure your DAW is set to receive MIDI from Animal.'}
                </p>
              </div>
              <div className="not-working">
                <strong>Not hearing anything?</strong>
                <ul>
                  <li>Check that your MIDI port is selected in Settings</li>
                  <li>Verify your DAW track is receiving from the correct port</li>
                  <li>Ensure your plugin's MIDI mapping is set correctly</li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="wizard-footer">
          {onCancel && step === 'plugin' && (
            <button className="wizard-btn cancel" onClick={onCancel}>
              Cancel
            </button>
          )}
          {step !== 'plugin' && (
            <button className="wizard-btn back" onClick={handleBack}>
              Back
            </button>
          )}
          <div className="spacer" />
          {step === 'test' ? (
            <button className="wizard-btn finish" onClick={handleComplete}>
              Finish Setup
            </button>
          ) : (
            <button
              className="wizard-btn next"
              onClick={handleNext}
              disabled={
                (step === 'plugin' && !selectedPluginId) ||
                (step === 'name' && !kitName.trim())
              }
            >
              Next
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
