/**
 * Logs Panel - Displays voice/event log
 */

import { useRef, useEffect } from 'react';
import { formatTimestamp } from '../../util/time';

export type LogEntryType = 'utterance' | 'intent' | 'event' | 'blocked' | 'animal' | 'system';

export interface LogEntry {
  timestamp: Date;
  type: LogEntryType;
  message: string;
}

interface LogsPanelProps {
  logs: LogEntry[];
}

export function LogsPanel({ logs }: LogsPanelProps) {
  const logEndRef = useRef<HTMLDivElement>(null);
  
  // Auto-scroll to bottom
  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);
  
  return (
    <section className="panel voice-log">
      <h2>Voice Log</h2>
      <div className="log-entries">
        {logs.map((entry, i) => (
          <div key={i} className={`log-entry log-${entry.type}`}>
            <span className="log-time">{formatTimestamp(entry.timestamp)}</span>
            <span className="log-message">{entry.message}</span>
          </div>
        ))}
        <div ref={logEndRef} />
      </div>
    </section>
  );
}
