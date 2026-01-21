/**
 * Context Panel - Displays machine context as JSON
 */

import type { AnimalContext } from '../../machine/types';

interface ContextPanelProps {
  context: AnimalContext;
}

export function ContextPanel({ context }: ContextPanelProps) {
  // Show a curated view of context (not all fields)
  const displayContext = {
    sessionId: context.sessionId,
    requestPrompt: context.requestPrompt,
    tempoBpm: context.tempoBpm,
    selectedGroove: context.selectedGroove,
    auditionIndex: context.auditionIndex,
    barsRemaining: context.barsRemaining,
    loopBarsPlayed: context.loopBarsPlayed,
    unsureCount: context.unsureCount,
    uiFallbackEnabled: context.uiFallbackEnabled,
    hasCandidates: context.candidates !== null,
  };
  
  return (
    <section className="panel context-panel">
      <h2>Context</h2>
      <pre className="context-json">
        {JSON.stringify(displayContext, null, 2)}
      </pre>
      {context.error && (
        <div className="context-error">
          <strong>Error:</strong> {context.error}
        </div>
      )}
    </section>
  );
}
