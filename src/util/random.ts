/**
 * Random Utility Functions
 * 
 * Deterministic randomness helpers for the application.
 */

/**
 * Pick a random element from an array
 */
export function pickRandom<T>(arr: T[]): T {
  if (arr.length === 0) {
    throw new Error('Cannot pick from empty array');
  }
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Pick a random element from an array with a fallback
 */
export function pickRandomOr<T>(arr: T[], fallback: T): T {
  if (arr.length === 0) return fallback;
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Shuffle an array (Fisher-Yates)
 */
export function shuffle<T>(arr: T[]): T[] {
  const result = [...arr];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Generate a random ID
 */
export function randomId(prefix = ''): string {
  const id = Math.random().toString(36).slice(2, 10);
  return prefix ? `${prefix}-${id}` : id;
}
