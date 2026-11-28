import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { haptic, HAPTIC_PATTERNS } from '@/game/haptics';
import { resetSettings, updateSettings } from '@/game/settings';

describe('haptics', () => {
  const vibrate = vi.fn(() => true);
  beforeEach(() => {
    localStorage.clear();
    resetSettings();
    vibrate.mockClear();
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true, writable: true });
  });
  afterEach(() => { delete (navigator as { vibrate?: unknown }).vibrate; });

  it('buzzes the pattern for the kind, on by default', () => {
    expect(haptic('land', 10_000)).toBe(true);
    expect(vibrate).toHaveBeenCalledWith(HAPTIC_PATTERNS.land);
  });
  it('does not stack the same buzz faster than its gap', () => {
    expect(haptic('fire', 20_000)).toBe(true);
    expect(haptic('fire', 20_030)).toBe(false);
    expect(haptic('fire', 20_200)).toBe(true);
    expect(vibrate).toHaveBeenCalledTimes(2);
  });
  it('is silent with the setting off, or with no motor at all', () => {
    updateSettings({ haptics: false });
    expect(haptic('hit', 30_000)).toBe(false);
    expect(vibrate).not.toHaveBeenCalled();
    updateSettings({ haptics: true });
    delete (navigator as { vibrate?: unknown }).vibrate;
    expect(haptic('hit', 40_000)).toBe(false);
  });
});
