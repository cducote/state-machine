/**
 * Machine Interpreter - Runtime wiring and subscriptions
 * 
 * This module handles:
 * - Creating the machine actor
 * - Wiring up subscriptions
 * - Providing a clean API for the UI
 * 
 * Designed to be environment-agnostic (could run in Node/Electron later).
 */

import { createActor, type Actor, type Snapshot } from 'xstate';
import { animalMachine } from '../machine/animalMachine';
import type { AnimalContext, AnimalEvent } from '../machine/types';
import { stateLogger, eventLogger } from './logger';

// ============================================================================
// TYPES
// ============================================================================

export type AnimalActor = Actor<typeof animalMachine>;
export type AnimalSnapshot = Snapshot<typeof animalMachine>;

export interface RuntimeOptions {
  /** Enable verbose logging */
  verbose?: boolean;
  /** Initial context overrides */
  initialContext?: Partial<AnimalContext>;
}

// ============================================================================
// STATE HELPERS
// ============================================================================

/**
 * Get state value as a dot-notation string
 * e.g., { sessionActive: 'auditioning' } → 'sessionActive.auditioning'
 */
export function getStateString(stateValue: unknown): string {
  if (typeof stateValue === 'string') {
    return stateValue;
  }
  if (typeof stateValue === 'object' && stateValue !== null) {
    const keys = Object.keys(stateValue);
    if (keys.length > 0) {
      const parent = keys[0];
      const child = (stateValue as Record<string, unknown>)[parent];
      if (typeof child === 'string') {
        return `${parent}.${child}`;
      }
      return `${parent}.${getStateString(child)}`;
    }
  }
  return 'unknown';
}

/**
 * Check if state matches a pattern
 * e.g., matchesState('sessionActive.auditioning', 'auditioning') → true
 */
export function matchesState(stateString: string, pattern: string): boolean {
  return stateString === pattern || stateString.endsWith(`.${pattern}`);
}

// ============================================================================
// RUNTIME CREATION
// ============================================================================

/**
 * Create and start the Animal machine runtime
 */
export function createAnimalRuntime(options: RuntimeOptions = {}): AnimalActor {
  const { verbose = false } = options;
  
  // Create the actor
  const actor = createActor(animalMachine);
  
  // Set up subscriptions for logging
  if (verbose) {
    let prevState = '';
    
    actor.subscribe((snapshot) => {
      const currentState = getStateString(snapshot.value);
      
      if (currentState !== prevState) {
        stateLogger.transition(prevState || 'initial', currentState);
        prevState = currentState;
      }
    });
  }
  
  // Start the actor
  actor.start();
  
  return actor;
}

// ============================================================================
// EVENT HELPERS
// ============================================================================

/**
 * Send an event to the machine with logging
 */
export function sendEvent(actor: AnimalActor, event: AnimalEvent): void {
  eventLogger.sent(event.type, event as Record<string, unknown>);
  actor.send(event);
}

/**
 * Check if an event can be sent in the current state
 */
export function canSendEvent(actor: AnimalActor, eventType: string): boolean {
  const snapshot = actor.getSnapshot();
  return snapshot.can({ type: eventType } as AnimalEvent);
}

// ============================================================================
// CONTEXT HELPERS
// ============================================================================

/**
 * Get current context from the machine
 */
export function getContext(actor: AnimalActor): AnimalContext {
  return actor.getSnapshot().context;
}

/**
 * Get current state string from the machine
 */
export function getState(actor: AnimalActor): string {
  return getStateString(actor.getSnapshot().value);
}

// ============================================================================
// SUBSCRIPTION HELPERS
// ============================================================================

export interface StateSubscription {
  unsubscribe: () => void;
}

/**
 * Subscribe to state changes
 */
export function subscribeToState(
  actor: AnimalActor,
  callback: (state: string, context: AnimalContext) => void
): StateSubscription {
  const subscription = actor.subscribe((snapshot) => {
    const state = getStateString(snapshot.value);
    callback(state, snapshot.context);
  });
  
  return {
    unsubscribe: () => subscription.unsubscribe(),
  };
}

/**
 * Subscribe to specific state entry
 */
export function onStateEntry(
  actor: AnimalActor,
  statePattern: string,
  callback: (context: AnimalContext) => void
): StateSubscription {
  let prevState = '';
  
  const subscription = actor.subscribe((snapshot) => {
    const currentState = getStateString(snapshot.value);
    
    if (matchesState(currentState, statePattern) && !matchesState(prevState, statePattern)) {
      callback(snapshot.context);
    }
    
    prevState = currentState;
  });
  
  return {
    unsubscribe: () => subscription.unsubscribe(),
  };
}

// ============================================================================
// SINGLETON RUNTIME (for simple apps)
// ============================================================================

let singletonRuntime: AnimalActor | null = null;

/**
 * Get or create the singleton runtime
 */
export function getRuntime(options?: RuntimeOptions): AnimalActor {
  if (!singletonRuntime) {
    singletonRuntime = createAnimalRuntime(options);
  }
  return singletonRuntime;
}

/**
 * Reset the singleton runtime
 */
export function resetRuntime(): void {
  if (singletonRuntime) {
    singletonRuntime.stop();
    singletonRuntime = null;
  }
}
