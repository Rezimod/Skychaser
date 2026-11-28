import { afterEach, describe, expect, it, vi } from 'vitest';
import { enterFullscreen, fullscreenSupported, isIPhone, needsHomeScreen, takeChosenExit, toggleFullscreen } from '@/game/console';

const setUA = (ua: string) => Object.defineProperty(navigator, 'userAgent', { value: ua, configurable: true });
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';

describe('fullscreen', () => {
  const real = navigator.userAgent;
  afterEach(() => {
    setUA(real);
    delete (document.documentElement as { requestFullscreen?: unknown }).requestFullscreen;
    delete (document.documentElement as { webkitRequestFullscreen?: unknown }).webkitRequestFullscreen;
    Object.defineProperty(document, 'fullscreenElement', { value: null, configurable: true });
  });

  it('an iPhone without element fullscreen is sent to the home screen; Android is not', () => {
    setUA(IPHONE);
    expect(isIPhone()).toBe(true);
    expect(fullscreenSupported()).toBe(false);
    expect(needsHomeScreen()).toBe(true);
    setUA(ANDROID);
    expect(needsHomeScreen()).toBe(false);
  });

  it('uses the prefixed call where only that exists, and the standard one first', async () => {
    const webkit = vi.fn();
    Object.assign(document.documentElement, { webkitRequestFullscreen: webkit });
    expect(fullscreenSupported()).toBe(true);
    expect(await enterFullscreen()).toBe(true);
    expect(webkit).toHaveBeenCalled();
    const std = vi.fn(async () => undefined);
    Object.assign(document.documentElement, { requestFullscreen: std });
    await enterFullscreen();
    expect(std).toHaveBeenCalledWith({ navigationUI: 'hide' });
  });

  it('a refused request resolves false rather than throwing', async () => {
    Object.assign(document.documentElement, { requestFullscreen: vi.fn(async () => { throw new Error('no gesture'); }) });
    expect(await enterFullscreen()).toBe(false);
  });

  it('leaving by the game’s own key is marked as chosen (the shell does not pause for it)', async () => {
    Object.defineProperty(document, 'fullscreenElement', { value: document.documentElement, configurable: true });
    const exit = vi.fn(async () => undefined);
    Object.assign(document, { exitFullscreen: exit });
    expect(await toggleFullscreen()).toBe(false);
    expect(exit).toHaveBeenCalled();
    expect(takeChosenExit()).toBe(true);
    expect(takeChosenExit()).toBe(false);
  });
});
