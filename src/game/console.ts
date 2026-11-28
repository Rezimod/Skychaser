// The browser as a console: fullscreen, the keyboard's reserved keys, the
// pointer, the screen's orientation. Every call is best-effort — iOS Safari
// has none of it and the game must play the same.

interface KeyboardLock { lock?: (keys?: string[]) => Promise<void>; unlock?: () => void }
interface OrientationLock { lock?: (o: string) => Promise<void>; unlock?: () => void }

/** Keys the game wants even where the browser would take them. */
const LOCKED_KEYS = ['Escape', 'Tab', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyE', 'KeyQ', 'KeyR', 'KeyT', 'KeyC', 'KeyV', 'KeyM', 'KeyL', 'Space'];

/** Safari before 16.4 (and iPadOS) only has the prefixed calls. */
interface WebkitElement { webkitRequestFullscreen?: (opts?: unknown) => Promise<void> | void }
interface WebkitDocument { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void; webkitFullscreenEnabled?: boolean }

const docEl = () => document.documentElement as HTMLElement & WebkitElement;
const wdoc = () => document as Document & WebkitDocument;

/** The page can take the whole screen: every desktop browser, Android, iPadOS.
 *  The iPhone cannot (only video goes fullscreen there): see `needsHomeScreen`. */
export function fullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  return typeof docEl().requestFullscreen === 'function' || typeof docEl().webkitRequestFullscreen === 'function';
}

/** What is fullscreen right now, prefixed or not. */
export function fullscreenElement(): Element | null {
  if (typeof document === 'undefined') return null;
  return document.fullscreenElement ?? wdoc().webkitFullscreenElement ?? null;
}

/** An iPhone (or iPod) browser: no element fullscreen, ever. */
export function isIPhone(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPhone|iPod/.test(navigator.userAgent);
}

/** Launched from the home screen: already as full as the screen gets. */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  return typeof window.matchMedia === 'function' && (window.matchMedia('(display-mode: fullscreen)').matches || window.matchMedia('(display-mode: standalone)').matches);
}

/** The only way to full screen on an iPhone is to add the game to the home screen. */
export function needsHomeScreen(): boolean {
  return isIPhone() && !isStandalone() && !fullscreenSupported();
}

/** The events that say fullscreen changed, prefixed or not. */
export const FULLSCREEN_EVENTS = ['fullscreenchange', 'webkitfullscreenchange'] as const;

/** Ask for the whole screen; needs a user gesture. Resolves false where it is not on offer.
 *  The whole document goes fullscreen, not the game's box: the sign-in dialog
 *  and anything else drawn outside the game's root must still show over it. */
export async function enterFullscreen(el: HTMLElement = document.documentElement): Promise<boolean> {
  if (!fullscreenSupported() || fullscreenElement()) return !!fullscreenElement();
  try {
    const w = el as HTMLElement & WebkitElement;
    if (typeof w.requestFullscreen === 'function') await w.requestFullscreen({ navigationUI: 'hide' });
    else await w.webkitRequestFullscreen?.();
  } catch {
    return false;
  }
  lockKeyboard();
  lockLandscape();
  return true;
}

/** Set while the player is leaving fullscreen on purpose (its own key):
 *  the shell pauses on a fullscreen lost by Esc or a swipe, not on this. */
let leaving = false;
/** Was the last exit from fullscreen asked for by the game itself? Read once. */
export function takeChosenExit(): boolean {
  const was = leaving;
  leaving = false;
  return was;
}

export async function exitFullscreen(chosen = false) {
  unlockKeyboard();
  if (!fullscreenElement()) return;
  leaving = chosen;
  try {
    if (typeof document.exitFullscreen === 'function' && document.fullscreenElement) await document.exitFullscreen();
    else await wdoc().webkitExitFullscreen?.();
  } catch { leaving = false; /* already out */ }
}

/** The fullscreen key: in, or (chosen, so the game does not pause) out. */
export async function toggleFullscreen(): Promise<boolean> {
  if (fullscreenElement()) { await exitFullscreen(true); return false; }
  return enterFullscreen();
}

function lockKeyboard() {
  const kb = (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;
  if (kb?.lock) kb.lock(LOCKED_KEYS).catch(() => undefined);
}
function unlockKeyboard() {
  const kb = (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;
  try { kb?.unlock?.(); } catch { /* not locked */ }
}

/** A phone turned on its side is a wider deck; only asked for on touch screens, and only in fullscreen. */
function lockLandscape() {
  if (typeof window.matchMedia !== 'function' || !window.matchMedia('(pointer: coarse)').matches) return;
  try {
    const o = (screen.orientation as ScreenOrientation & OrientationLock | undefined);
    if (o?.lock) o.lock('landscape').catch(() => undefined);
  } catch {
    // No orientation lock on offer (iPadOS, desktop): the game plays either way up.
  }
}

export function lockPointer(el: HTMLElement) {
  if (document.pointerLockElement === el || typeof el.requestPointerLock !== 'function') return;
  try {
    const req = el.requestPointerLock() as unknown;
    if (req instanceof Promise) req.catch(() => undefined);
  } catch {
    // Pointer lock is optional — drag still looks around.
  }
}

export function unlockPointer() {
  if (document.pointerLockElement && typeof document.exitPointerLock === 'function') document.exitPointerLock();
}

/** The element an event happened on. `selectstart` and some touch events
 *  arrive with a text node as their target, and the document or the window
 *  can be one too: none of those has `closest`. */
export function eventElement(e: Event): Element | null {
  const n = e.target;
  if (typeof Element !== 'undefined' && n instanceof Element) return n;
  if (typeof Node !== 'undefined' && n instanceof Node) return n.parentElement;
  return null;
}

/** No context menu, no text selection, no pull-to-refresh on the game's root. */
export function attachConsoleGuards(root: HTMLElement): () => void {
  const stop = (e: Event) => {
    const el = eventElement(e);
    if (el && el.closest('input, textarea, select, [data-selectable]')) return;
    e.preventDefault();
  };
  root.addEventListener('contextmenu', stop);
  root.addEventListener('selectstart', stop);
  root.addEventListener('dragstart', stop);
  return () => {
    root.removeEventListener('contextmenu', stop);
    root.removeEventListener('selectstart', stop);
    root.removeEventListener('dragstart', stop);
  };
}
