/**
 * Structured Logger for AnimalAI
 * 
 * Provides consistent logging for:
 * - State transitions
 * - Events
 * - Actor lifecycle
 * - Voice routing
 */

import { formatTimestamp } from '../util/time';

// ============================================================================
// LOG ENTRY TYPES
// ============================================================================

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export type LogCategory = 
  | 'state'
  | 'event'
  | 'actor'
  | 'voice'
  | 'narration'
  | 'system';

export interface LogEntry {
  timestamp: Date;
  level: LogLevel;
  category: LogCategory;
  message: string;
  data?: Record<string, unknown>;
}

// ============================================================================
// LOG STORE
// ============================================================================

type LogListener = (entry: LogEntry) => void;

class LogStore {
  private entries: LogEntry[] = [];
  private listeners: Set<LogListener> = new Set();
  private maxEntries = 500;
  
  add(entry: LogEntry): void {
    this.entries.push(entry);
    
    // Trim old entries
    if (this.entries.length > this.maxEntries) {
      this.entries = this.entries.slice(-this.maxEntries);
    }
    
    // Notify listeners
    for (const listener of this.listeners) {
      listener(entry);
    }
  }
  
  getAll(): LogEntry[] {
    return [...this.entries];
  }
  
  getRecent(count: number): LogEntry[] {
    return this.entries.slice(-count);
  }
  
  clear(): void {
    this.entries = [];
  }
  
  subscribe(listener: LogListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

export const logStore = new LogStore();

// ============================================================================
// LOGGING FUNCTIONS
// ============================================================================

function createEntry(
  level: LogLevel,
  category: LogCategory,
  message: string,
  data?: Record<string, unknown>
): LogEntry {
  return {
    timestamp: new Date(),
    level,
    category,
    message,
    data,
  };
}

export function logDebug(category: LogCategory, message: string, data?: Record<string, unknown>): void {
  const entry = createEntry('debug', category, message, data);
  logStore.add(entry);
  console.debug(`[${category}] ${message}`, data || '');
}

export function logInfo(category: LogCategory, message: string, data?: Record<string, unknown>): void {
  const entry = createEntry('info', category, message, data);
  logStore.add(entry);
  console.log(`[${category}] ${message}`, data || '');
}

export function logWarn(category: LogCategory, message: string, data?: Record<string, unknown>): void {
  const entry = createEntry('warn', category, message, data);
  logStore.add(entry);
  console.warn(`[${category}] ${message}`, data || '');
}

export function logError(category: LogCategory, message: string, data?: Record<string, unknown>): void {
  const entry = createEntry('error', category, message, data);
  logStore.add(entry);
  console.error(`[${category}] ${message}`, data || '');
}

// ============================================================================
// SPECIALIZED LOGGERS
// ============================================================================

export const stateLogger = {
  transition: (from: string, to: string, event?: string) => {
    logInfo('state', `${from} → ${to}`, event ? { event } : undefined);
  },
  entry: (state: string) => {
    logDebug('state', `Entered: ${state}`);
  },
  exit: (state: string) => {
    logDebug('state', `Exited: ${state}`);
  },
};

export const eventLogger = {
  sent: (eventType: string, payload?: Record<string, unknown>) => {
    logInfo('event', `Sent: ${eventType}`, payload);
  },
  received: (eventType: string, payload?: Record<string, unknown>) => {
    logDebug('event', `Received: ${eventType}`, payload);
  },
  blocked: (eventType: string, reason: string) => {
    logWarn('event', `Blocked: ${eventType} - ${reason}`);
  },
};

export const actorLogger = {
  started: (actorName: string) => {
    logDebug('actor', `Started: ${actorName}`);
  },
  stopped: (actorName: string) => {
    logDebug('actor', `Stopped: ${actorName}`);
  },
  error: (actorName: string, error: string) => {
    logError('actor', `Error in ${actorName}: ${error}`);
  },
};

export const voiceLogger = {
  utterance: (text: string) => {
    logInfo('voice', `Utterance: "${text}"`);
  },
  intent: (intent: string, confidence: string) => {
    logInfo('voice', `Intent: ${intent} (${confidence})`);
  },
  blocked: (intent: string, reason: string) => {
    logWarn('voice', `Blocked: ${intent} - ${reason}`);
  },
};

export const narrationLogger = {
  request: (kind: string) => {
    logDebug('narration', `Request: ${kind}`);
  },
  response: (line: string, source: 'llm' | 'cache' | 'fallback') => {
    logInfo('narration', `Response (${source}): "${line}"`);
  },
  error: (error: string) => {
    logWarn('narration', `Error: ${error}`);
  },
};

// ============================================================================
// LOG FORMATTING
// ============================================================================

export function formatLogEntry(entry: LogEntry): string {
  const time = formatTimestamp(entry.timestamp);
  const levelIcon = {
    debug: '🔍',
    info: 'ℹ️',
    warn: '⚠️',
    error: '❌',
  }[entry.level];
  
  let formatted = `${time} ${levelIcon} [${entry.category}] ${entry.message}`;
  if (entry.data) {
    formatted += ` ${JSON.stringify(entry.data)}`;
  }
  return formatted;
}
