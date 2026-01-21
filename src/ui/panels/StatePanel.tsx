/**
 * State Panel - Displays current machine state
 */

import type { AnimalContext } from '../../machine/types';
import { getStateString } from '../../runtime/interpret';

interface StatePanelProps {
  stateValue: unknown;
  context: AnimalContext;
}

export function StatePanel({ stateValue, context }: StatePanelProps) {
  const currentState = getStateString(stateValue);
  
  return (
    <section className="panel state-panel">
      <h2>Current State</h2>
      <div className="state-display">
        <code className="state-name">{currentState}</code>
      </div>
      {context.sessionId && (
        <div className="state-session">
          <small>Session: {context.sessionId}</small>
        </div>
      )}
    </section>
  );
}
