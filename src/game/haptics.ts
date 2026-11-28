// Short buzzes under the thumb, where the device has a motor and the player
// has not turned them off. Android Chrome vibrates; iOS Safari has no
// Vibration API at all, and this is then a no-op.

import { getSettings } from './settings';

export type HapticKind = 'tap' | 'fire' | 'hit' | 'land';

/** Milliseconds, or an on/off pattern: a tap is barely there, a touchdown is a thud. */
export const HAPTIC_PATTERNS: Record<HapticKind, number | number[]> = {
  tap: 8,
  fire: 12,
  hit: [28, 40, 18],
  land: [40, 30, 60],
};

/** The same pattern is not stacked faster than this (a held trigger, a burst of hits). */
const MIN_GAP_MS: Record<HapticKind, number> = { tap: 0, fire: 90, hit: 160, land: 600 };
const last: Partial<Record<HapticKind, number>> = {};

export function hapticsAvailable(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

/** Buzz, if there is a motor, the setting is on and the page is in front. */
export function haptic(kind: HapticKind, now = typeof performance !== 'undefined' ? performance.now() : Date.now()): boolean {
  if (!hapticsAvailable() || !getSettings().haptics) return false;
  if (typeof document !== 'undefined' && document.hidden) return false;
  const prev = last[kind];
  if (prev !== undefined && now - prev < MIN_GAP_MS[kind]) return false;
  last[kind] = now;
  try {
    return navigator.vibrate(HAPTIC_PATTERNS[kind]);
  } catch {
    return false;
  }
}
