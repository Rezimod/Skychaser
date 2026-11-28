'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Maximize, Minimize, Share, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { FULLSCREEN_EVENTS, fullscreenElement, fullscreenSupported, isIPhone, needsHomeScreen, toggleFullscreen } from '@/game/console';

// ── The iPhone's way to full screen: a one-line hint, shown once on its own
// and again whenever the fullscreen key is pressed there. ──
const HINT_SEEN = 'stellar_explore_home_hint';
const hintListeners = new Set<() => void>();
let hintOpen = false;
const setHint = (on: boolean) => {
  hintOpen = on;
  for (const fn of hintListeners) fn();
};
export const showHomeScreenHint = () => setHint(true);
const subscribeHint = (fn: () => void) => { hintListeners.add(fn); return () => { hintListeners.delete(fn); }; };
const readHint = () => hintOpen;

function subscribeFullscreen(fn: () => void) {
  for (const e of FULLSCREEN_EVENTS) document.addEventListener(e, fn);
  return () => { for (const e of FULLSCREEN_EVENTS) document.removeEventListener(e, fn); };
}
const isFull = () => !!fullscreenElement();

type Mode = 'none' | 'api' | 'home';

/** One tap to the whole screen (and back). On an iPhone, where a page
 *  cannot go fullscreen, the same key explains Add to Home Screen instead.
 *  Renders nothing where neither is on offer (an app already installed). */
export function FullscreenButton({ className, label = false }: { className?: string; label?: boolean }) {
  const t = useTranslations('play.fullscreen');
  const [mode, setMode] = useState<Mode>('none');
  const full = useSyncExternalStore(subscribeFullscreen, isFull, () => false);
  useEffect(() => { setMode(fullscreenSupported() ? 'api' : needsHomeScreen() ? 'home' : 'none'); }, []);
  if (mode === 'none') return null;
  const name = mode === 'home' ? t('enter') : full ? t('exit') : t('enter');
  const press = () => {
    if (mode === 'home') { showHomeScreenHint(); return; }
    const wasFull = !!fullscreenElement();
    // An iPhone that offers the call but refuses it: the home screen is the way.
    void toggleFullscreen().then((on) => { if (!on && !wasFull && isIPhone()) showHomeScreenHint(); });
  };
  return (
    <button type="button" className={className} data-full={full}
      // On the lift, not the press: a finger's pointerdown is not a user
      // gesture the browser will grant fullscreen to, its pointerup is. And a
      // phone sends no click while the other thumb is on the stick.
      onPointerUp={(e) => { if (e.button === 0) { e.preventDefault(); press(); } }}
      onClick={(e) => { if (e.detail === 0) press(); }}
      aria-label={name} title={name} aria-pressed={full}>
      {full ? <Minimize size={18} aria-hidden /> : <Maximize size={18} aria-hidden />}
      {label && <span>{name}</span>}
    </button>
  );
}

/** The hint itself, mounted once by the shell. On an iPhone's first visit
 *  it comes up by itself, once; after that only from the fullscreen key. */
export function HomeScreenHint({ auto }: { auto: boolean }) {
  const t = useTranslations('play.fullscreen');
  const open = useSyncExternalStore(subscribeHint, readHint, () => false);
  useEffect(() => {
    if (!auto || !needsHomeScreen()) return;
    try {
      if (localStorage.getItem(HINT_SEEN)) return;
      localStorage.setItem(HINT_SEEN, '1');
    } catch { /* private mode: shown, not remembered */ }
    setHint(true);
  }, [auto]);
  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => setHint(false), 9000);
    return () => window.clearTimeout(id);
  }, [open]);
  if (!open) return null;
  return (
    <div className="home-hint" role="status">
      <Share size={18} aria-hidden className="home-hint__icon" />
      <p><b>{t('homeTitle')}</b> {t('homeBody')}</p>
      <button type="button" className="home-hint__close" onClick={() => setHint(false)} aria-label={t('close')}><X size={16} aria-hidden /></button>
    </div>
  );
}
